// One JSON file per language and namespace, keyed by the English text
// ("<text>|<ctx>" for a context-specific translation). English needs no file.
import hiAdmin from './locales/hi/admin.json';
import hiAuth from './locales/hi/auth.json';
import hiCommon from './locales/hi/common.json';
import hiParent from './locales/hi/parent.json';
import hiStudent from './locales/hi/student.json';
import hiTeacher from './locales/hi/teacher.json';
import teAdmin from './locales/te/admin.json';
import teAuth from './locales/te/auth.json';
import teCommon from './locales/te/common.json';
import teParent from './locales/te/parent.json';
import teStudent from './locales/te/student.json';
import teTeacher from './locales/te/teacher.json';

export type Namespace = 'common' | 'auth' | 'student' | 'teacher' | 'parent' | 'admin';
type Catalog = Partial<Record<string, string>>;

export const CATALOGS: Record<'en' | 'hi' | 'te', Partial<Record<Namespace, Catalog>>> = {
  en: {},
  hi: { common: hiCommon, auth: hiAuth, student: hiStudent, teacher: hiTeacher, parent: hiParent, admin: hiAdmin },
  te: { common: teCommon, auth: teAuth, student: teStudent, teacher: teTeacher, parent: teParent, admin: teAdmin },
};
