import { Platform } from 'react-native';
import ReactNativeBlobUtil from 'react-native-blob-util';
import { Env } from '../config/env';
import { translate } from '../i18n';
import { ApiError, getAuthToken, refreshSession } from './client';
import { isTrustedForAuth } from './urls';

interface PdfOptions {
  /** API path, e.g. `/student/profile/report`. */
  path: string;
  /** File name in app storage, e.g. `progress-report.pdf`. */
  fileName: string;
  /** Title of the Android "open with" chooser. */
  chooserTitle: string;
  /** Shown when the server answers with an error. */
  failureMessage: string;
}

/** App cache directory (OS may purge it) - used on both platforms, never DocumentDir. */
const REPORT_DIR = () => ReactNativeBlobUtil.fs.dirs.CacheDir;

/**
 * Deletes every PDF this module saved in the cache directory (called on
 * sign-out so reports and invoices don't outlive the session). Best-effort.
 */
export async function clearDownloadedFiles(): Promise<void> {
  try {
    const dir = REPORT_DIR();
    const names = await ReactNativeBlobUtil.fs.ls(dir);
    await Promise.all(
      names
        .filter(n => /\.pdf$/i.test(n))
        .map(n => ReactNativeBlobUtil.fs.unlink(`${dir}/${n}`).catch(() => undefined)),
    );
  } catch {
    /* best-effort */
  }
}

/**
 * Downloads a PDF from the API (GET, Bearer auth) to app storage and opens it:
 * the system viewer on Android, the preview sheet (with Share) on iOS.
 */
async function downloadPdf(opts: PdfOptions, retried = false): Promise<void> {
  const { path: apiPath, fileName, chooserTitle, failureMessage } = opts;
  const token = getAuthToken();
  if (!token) throw new ApiError(translate('student', 'Please sign in again.'), { status: 401, kind: 'auth' });

  const url = `${Env.apiBaseUrl}${apiPath}`;
  // Same strict origin check as media: never send the token elsewhere.
  if (!isTrustedForAuth(url)) {
    throw new ApiError(failureMessage, { status: 0, kind: 'http' });
  }

  const path = `${REPORT_DIR()}/${fileName}`;

  const res = await ReactNativeBlobUtil.config({ path, fileCache: true }).fetch(
    'GET',
    url,
    { Authorization: `Bearer ${token}`, Accept: 'application/pdf' },
  );
  // blob-util 1.x types `path()` as nullable (null for in-memory bodies); with `config({ path })` it is always the file.
  const file = res.path() ?? path;
  const status = res.info().status;
  if (status < 200 || status >= 300) {
    // The error body (JSON) was saved in place of the PDF: read its code before removing it.
    const failure = await ReactNativeBlobUtil.fs
      .readFile(file, 'utf8')
      .then(text => JSON.parse(text) as { code?: string; message?: string })
      .catch(() => null);
    await ReactNativeBlobUtil.fs.unlink(file).catch(() => undefined);
    // 2026-11-29: the plan doesn't include PDF downloads (403 plan_upgrade_required).
    if (status === 403 && failure?.code === 'plan_upgrade_required') {
      throw new ApiError(failure.message ?? failureMessage, { status, kind: 'forbidden', code: failure.code });
    }
    // The 15-minute access token ran out (2026-11-29): renew it once and download again.
    if (status === 401 && !retried && (await refreshSession())) return downloadPdf(opts, true);
    throw new ApiError(
      status === 401 ? translate('student', 'Please sign in again.') : failureMessage,
      { status, kind: status === 401 ? 'auth' : status >= 500 ? 'server' : 'http' },
    );
  }

  // blob-util 1.x: `open.chooser` is the old `android.actionViewIntent(path, mime, title)`;
  // `open.file` on iOS is the preview sheet that 0.25's (crossed) `ios.openDocument` showed.
  if (Platform.OS === 'android') {
    await ReactNativeBlobUtil.open.chooser(file, { mime: 'application/pdf', title: chooserTitle });
  } else {
    await ReactNativeBlobUtil.open.file(file, { mime: 'application/pdf' });
  }
}

/** The signed-in student's PDF progress report (`GET /student/profile/report`). */
export const downloadStudentReport = () =>
  downloadPdf({
    path: '/student/profile/report',
    fileName: 'progress-report.pdf',
    chooserTitle: translate('student', 'Open progress report'),
    failureMessage: translate('student', 'Couldn’t download your report.'),
  });

/** An invoice PDF (`GET /billing/invoices/:id/download`; an institution admin's: `/admin/billing/invoices`). */
export const downloadInvoice = (invoiceId: number, number: string, base = '/billing/invoices') =>
  downloadPdf({
    path: `${base}/${invoiceId}/download`,
    fileName: `${number.replace(/[^\w.-]/g, '_')}.pdf`,
    chooserTitle: translate('student', 'Open invoice'),
    failureMessage: translate('student', 'Couldn’t download the invoice.'),
  });

/** 2026-11-29: a parent's PDF report card for one child (`GET /parent/children/:id/report`). */
export const downloadChildReport = (studentId: number, childName: string) =>
  downloadPdf({
    path: `/parent/children/${studentId}/report`,
    fileName: `report-card-${childName.replace(/[^\w.-]/g, '_')}.pdf`,
    chooserTitle: translate('parent', 'Open report card'),
    failureMessage: translate('parent', 'Couldn’t download the report card.'),
  });
