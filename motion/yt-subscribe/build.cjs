/* Inlines Inter, the avatar and channel.json into one self-contained yt-subscribe.html. */
const fs = require('fs');
const path = require('path');

const here = __dirname;
const root = path.join(here, '..', '..');
const src = fs.readFileSync(path.join(here, 'src.html'), 'utf8');
const inter = fs.readFileSync(path.join(root, 'public', 'landing', 'inter.woff2')).toString('base64');
const avatar = fs.readFileSync(path.join(here, 'avatar.jpg')).toString('base64');
const profile = JSON.stringify(JSON.parse(fs.readFileSync(path.join(here, 'channel.json'), 'utf8')));

const out = src.replace('__INTER_B64__', inter).replace('__AVATAR_B64__', avatar).replace('__CHANNEL_JSON__', profile);
fs.writeFileSync(path.join(here, 'yt-subscribe.html'), out);
console.log('yt-subscribe.html', (out.length / 1024).toFixed(0) + ' KB');
