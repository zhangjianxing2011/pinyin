import type { CapacitorConfig } from '@capacitor/cli'
const config: CapacitorConfig = {
  appId:'app.ziji.literacy', appName:'字记', webDir:'dist',
  backgroundColor:'#f8f7f1', server:{androidScheme:'https'},
  android:{allowMixedContent:false, backgroundColor:'#f8f7f1'},
  plugins:{SystemBars:{insetsHandling:'native',style:'LIGHT'},CapacitorSQLite:{androidIsEncryption:false}}
}
export default config
