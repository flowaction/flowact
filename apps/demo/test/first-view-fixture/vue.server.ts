import { renderToString } from 'vue/server-renderer';
import { app } from './vue.ts';
export const render = () => renderToString(app());
