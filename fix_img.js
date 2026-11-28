const fs = require('fs');
const filePath = 'src/components/zoon-os/ZoonChat.tsx';
let content = fs.readFileSync(filePath, 'utf8');

content = content.replace(
  /img: \(\{ src, alt, \.\.\.props \}\) => \{/g,
  'img: ({ src, alt, node, ref, ...props }: any) => {'
);

fs.writeFileSync(filePath, content);
