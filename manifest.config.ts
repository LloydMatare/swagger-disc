import { defineManifest } from '@crxjs/vite-plugin';
import pkg from './package.json';

export default defineManifest({
  manifest_version: 3,
  name: 'Swagger → Architecture',
  version: pkg.version,
  description:
    'Capture an OpenAPI/Swagger spec from any site and generate a detailed system architecture with feature specifications.',
  action: {
    default_title: 'Open Swagger → Architecture panel',
  },
  background: {
    service_worker: 'src/background/index.ts',
    type: 'module',
  },
  side_panel: {
    default_path: 'src/sidepanel/index.html',
  },
  options_page: 'src/options/index.html',
  permissions: [
    'sidePanel',
    'storage',
    'scripting',
    'activeTab',
    'tabs',
    'webRequest',
    'downloads',
  ],
  host_permissions: ['<all_urls>'],
});
