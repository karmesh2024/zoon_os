const fs = require('fs');
const path = require('path');

function processDir(dir) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const fullPath = path.join(dir, file);
    if (fs.statSync(fullPath).isDirectory()) {
      processDir(fullPath);
    } else if (fullPath.endsWith('.ts') || fullPath.endsWith('.tsx')) {
      let content = fs.readFileSync(fullPath, 'utf8');
      if (content.includes('supabase!.from(')) {
          content = content.replace(/supabase!\.from\(/g, '(supabase as any).from(');
          fs.writeFileSync(fullPath, content);
      }
      if (content.includes('supabase.from(')) {
          content = content.replace(/supabase\.from\(/g, '(supabase as any).from(');
          fs.writeFileSync(fullPath, content);
      }
    }
  }
}

processDir(path.join(__dirname, 'src'));
console.log('Fixed supabase.from in all files');
