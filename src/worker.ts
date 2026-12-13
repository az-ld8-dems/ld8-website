// Worker entry point. EmDash's worker wraps Astro's handler and adds its cron
// handler (scheduled publishing, backups). The co-editing room and plugin bridge
// classes are exported only because the module expects them; they need no
// bindings unless co-editing or sandboxed plugins are turned on.
export {
  EmDashWorker as default,
  EmDashRoom,
  EmDashRoomSite,
  PluginBridge,
} from '@emdash-cms/cloudflare/worker';
