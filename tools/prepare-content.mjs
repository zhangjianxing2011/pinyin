import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const root = fileURLToPath(new URL('../', import.meta.url))
const require = createRequire(import.meta.url)
const source = dirname(require.resolve('hanzi-writer-data/package.json'))
const writer = dirname(require.resolve('hanzi-writer/package.json'))
const target = join(root, 'public/hanzi')
const notices = join(root, 'public/notices')
const indexDir = join(root, 'src/content')
for (const dir of [target, notices, indexDir]) mkdirSync(dir, { recursive: true })

function put(path, input) {
  const bytes = Buffer.from(input)
  if (!existsSync(path) || !readFileSync(path).equals(bytes)) writeFileSync(path, bytes)
}
function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex')
}
function requireFile(dir, file, needle) {
  const fileContents = readFileSync(join(dir, file))
  if (!fileContents.includes(needle)) throw new Error('授权文件无效：' + file)
  return fileContents
}

const license = requireFile(source, 'ARPHICPL.TXT', 'ARPHIC PUBLIC LICENSE')
const copyright = requireFile(writer, 'COPYING.md', 'Arphic')
const licenseMIT = requireFile(writer, 'LICENSE', 'David Chanin')
const version = require('hanzi-writer-data/package.json').version
const writerVersion = require('hanzi-writer/package.json').version
if (version !== '2.0.1' || writerVersion !== '3.7.3') throw new Error('字库版本已变动，需重新核对数据、样例和许可')

const chars = readdirSync(source).filter(name => /^.\.json$/u.test(name))
  .map(name => name.slice(0, -5)).sort((a, b) => a.codePointAt(0) - b.codePointAt(0))
if (chars.length !== 9574 || new Set(chars).size !== chars.length) throw new Error('字库缺失或重复，期望 9574 个字')
const samples = new Map([['用', 5], ['银', 11], ['行', 6], ['人', 2], ['永', 5], ['女', 3], ['木', 4]])
function validate(char, bytes) {
  const { strokes, medians } = JSON.parse(bytes.toString('utf8'))
  if (!Array.isArray(strokes) || !strokes.length || !Array.isArray(medians) ||
      strokes.length !== medians.length ||
      strokes.some(d => typeof d !== 'string' || !/^M[-0-9 .MLQCZ,]+Z\s*$/i.test(d)) ||
      medians.some(path => !Array.isArray(path) || path.length < 2 ||
        path.some(p => !Array.isArray(p) || p.length !== 2 || !p.every(Number.isFinite)))) {
    throw new Error(char + ' 字形的轮廓或轨迹无效')
  }
  if (samples.has(char) && samples.get(char) !== strokes.length) throw new Error(char + ' 笔画数不符')
}

// Each bundle is an archive of verbatim JSON members. No rewriting, rounding, or extra separators.
const groupSize = 32
const offsets = []
const digests = []
const packageDigest = createHash('sha256')
let bytesTotal = 0
for (let first = 0; first < chars.length; first += groupSize) {
  let end = 0
  const members = chars.slice(first, first + groupSize).map(char => {
    const bytes = readFileSync(join(source, char + '.json'))
    validate(char, bytes)
    end += bytes.length
    offsets.push(end)
    return bytes
  })
  const group = Buffer.concat(members)
  bytesTotal += group.length
  packageDigest.update(group)
  digests.push(sha256(group))
  put(join(target, first / groupSize + '.bin'), group)
}
const dataHash = packageDigest.digest('hex')
if (dataHash !== 'cd01f82a6a1e4b4656b63a125186aeaa1486e1f6b41a9213fca6cbb9b5d4a7a0' ||
    sha256(license) !== '5590533436c70f10f2f524ee61456238c290175c6662fbe1c700b5f038a6d328') {
  throw new Error('资源或许可内容与已核对的 hanzi-writer-data 2.0.1 不同')
}
put(join(target, 'ARPHICPL.TXT'), license)
put(join(notices, 'hanzi-writer-COPYING.md'), copyright)
put(join(notices, 'hanzi-writer-LICENSE.txt'), licenseMIT)
put(join(notices, 'hanzi-writer-data.json'), JSON.stringify({
  name: 'hanzi-writer-data', version, count: chars.length, bytes: bytesTotal,
  sha256: dataHash, license: 'Arphic Public License',
  licenseFile: '/hanzi/ARPHICPL.TXT', licenseSHA256: sha256(license),
  attribution: copyright.toString('utf8'),
  source: 'https://registry.npmjs.org/hanzi-writer-data/-/hanzi-writer-data-' + version + '.tgz',
  archive: 'Verbatim JSON members, sorted by Unicode code point. Byte offsets reset in each 32-member group.',
  renderer: { name: 'hanzi-writer', version: writerVersion, license: 'MIT', source: 'https://github.com/chanind/hanzi-writer' }
}, null, 2))
put(join(indexDir, 'glyphIndex.json'), JSON.stringify({
  version, chars: chars.join(''), groupSize, offsets, digests
}) + '\n')
console.log('离线字库已校验：' + chars.length + ' 字，' + digests.length + ' 组，' + bytesTotal + ' 字节')
