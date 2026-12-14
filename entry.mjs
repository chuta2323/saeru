/** @file @brief Resume the last game at the application root; explicit tabs start their own game. */
import {resumePage} from './session.mjs';
const target=location.pathname.endsWith('/')?resumePage():null;
if (target) {
  location.replace(new URL(target,location.href));
} else {
  await import('./app.mjs');
}
