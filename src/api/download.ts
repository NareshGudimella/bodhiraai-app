import { Platform } from 'react-native';
import ReactNativeBlobUtil from 'react-native-blob-util';
import { Env } from '../config/env';
import { translate } from '../i18n';
import { ApiError, getAuthToken } from './client';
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
async function downloadPdf({ path: apiPath, fileName, chooserTitle, failureMessage }: PdfOptions): Promise<void> {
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
  const status = res.info().status;
  if (status < 200 || status >= 300) {
    await ReactNativeBlobUtil.fs.unlink(res.path()).catch(() => undefined);
    throw new ApiError(
      status === 401 ? translate('student', 'Please sign in again.') : failureMessage,
      { status, kind: status === 401 ? 'auth' : status >= 500 ? 'server' : 'http' },
    );
  }

  if (Platform.OS === 'android') {
    await ReactNativeBlobUtil.android.actionViewIntent(res.path(), 'application/pdf', chooserTitle);
  } else {
    await ReactNativeBlobUtil.ios.openDocument(res.path());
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

/** An invoice PDF (`GET /billing/invoices/:id/download`). */
export const downloadInvoice = (invoiceId: number, number: string) =>
  downloadPdf({
    path: `/billing/invoices/${invoiceId}/download`,
    fileName: `${number.replace(/[^\w.-]/g, '_')}.pdf`,
    chooserTitle: translate('student', 'Open invoice'),
    failureMessage: translate('student', 'Couldn’t download the invoice.'),
  });
