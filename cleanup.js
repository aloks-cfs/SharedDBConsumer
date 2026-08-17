const fs = require('fs');
const path = require('path');

function removePath(targetPath) {
  if (fs.existsSync(targetPath)) {
    const stat = fs.statSync(targetPath);

    if (stat.isDirectory()) {
      fs.rmSync(targetPath, {recursive: true, force: true});
      console.log(`Deleted folder: ${targetPath}`);
    } else if (stat.isFile()) {
      fs.rmSync(targetPath, {force: true});
      console.log(`Deleted file: ${targetPath}`);
    }
  }
}

// Root common to Android and iOS
removePath(path.join(__dirname, 'node_modules'));
removePath(path.join(__dirname, 'yarn.lock'));

//Android - Specific to Android
removePath(path.join(__dirname, 'android', '.gradle'));
removePath(path.join(__dirname, 'android', '.kotlin'));
removePath(path.join(__dirname, 'android', '.idea'));
removePath(path.join(__dirname, 'android', 'build'));
removePath(path.join(__dirname, 'android', 'app', 'build'));
removePath(path.join(__dirname, 'android', 'app', '.cxx'));

//iOS - Specific to iOS
removePath(path.join(__dirname, 'ios', 'build'));
removePath(path.join(__dirname, 'ios', 'Pods'));
removePath(path.join(__dirname, 'ios', '.xcode.env.local'));
removePath(path.join(__dirname, 'ios', 'Podfile.lock'));

console.log('Cleanup complete.');
