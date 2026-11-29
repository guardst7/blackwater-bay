const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const root = __dirname;
const output = path.resolve(process.argv[2] || '_site');
if (output === root || root.startsWith(output + path.sep)) {
  throw new Error('Build into a separate directory.');
}

function filesIn(directory) {
  return fs.readdirSync(path.join(root, directory), { withFileTypes: true })
    .flatMap(entry => {
      const name = directory + '/' + entry.name;
      if (entry.isDirectory()) return filesIn(name);
      return entry.isFile() && !entry.name.startsWith('.') && !entry.name.endsWith('.md') ? [name] : [];
    }).sort();
}

const workerSource = 'assets/pwa/sw.js';
const sources = [...filesIn('assets'), ...filesIn('config')]
  .filter(name => name !== workerSource && name !== 'assets/ships/reference_ships.jpeg');
const read = name => fs.readFileSync(path.join(root, name));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const game = read('Blackwater_Bay.html');
const worker = read(workerSource).toString('utf8');
const assets = sources.map(name => [name, read(name)]);
const release = process.argv[3] || hash(JSON.stringify([
  hash(game), hash(worker), ...assets.map(([name, bytes]) => [name, hash(bytes)])
])).slice(0, 16);
if (!/^[a-z0-9-]+$/i.test(release)) throw new Error('Invalid release identifier.');

const htmlMarker = '<meta name="blackwater-release" content="">';
const workerMarker = '// BUILD_DATA';
if (!game.includes(htmlMarker) || !worker.includes(workerMarker)) {
  throw new Error('Missing release marker.');
}
const html = Buffer.from(game.toString('utf8').replace(htmlMarker,
  `<meta name="blackwater-release" content="${release}">`));
const files = [['index.html', html], ['Blackwater_Bay.html', html], ...assets];
const inventory = files.map(([name, bytes]) => [name, hash(bytes)]);
const builtWorker = worker.replace(workerMarker,
  `const RELEASE = ${JSON.stringify(release)};\nconst INVENTORY = ${JSON.stringify(inventory, null, 2)};`);

for (const [name, bytes] of [...files, ['service-worker.js', builtWorker], ['.nojekyll', '']]) {
  const destination = path.join(output, name);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.writeFileSync(destination, bytes);
}
console.log(`Built Blackwater Bay ${release} with ${inventory.length} offline files.`);
