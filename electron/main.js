const { app, BrowserWindow } = require('electron');
const path = require('path');

function createWindow() {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
      webSecurity: false, // 临时关闭安全策略，防止本地图片/资源加载被拦截
    },
    autoHideMenuBar: true,
  });

  // ✅ 使用 app.isPackaged 判断是否打包，比 process.env 更稳
  if (!app.isPackaged) {
    win.loadURL('http://localhost:5173');
    win.webContents.openDevTools(); // 开发模式打开控制台
  } else {
    // 生产环境
    // 注意：__dirname 在打包后位于 app.asar/electron 目录
    // 所以 ../dist/index.html 是正确的相对路径
    const indexPath = path.join(__dirname, '../dist/index.html');
    
    win.loadFile(indexPath).catch((e) => {
        console.error('加载失败:', e);
    });
    
    // 👇👇👇 关键：暂时打开控制台，帮你看看到底报什么错！👇👇👇
    // 等修复好了，记得把这行注释掉
    //win.webContents.openDevTools(); 
  }
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});