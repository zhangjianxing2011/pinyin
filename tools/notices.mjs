import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

// Keep builds offline. The native notices below are pinned to the versions used by
// Capacitor Android and the SQLite plugin, including SQLCipher's submodule commits.
const nativeNotices = `SQLCipher for Android 4.17.0 · BSD-3-Clause
https://github.com/sqlcipher/sqlcipher-android/blob/v4.17.0/LICENSE

Copyright (c) 2008-2023, ZETETIC LLC
All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:
    * Redistributions of source code must retain the above copyright
      notice, this list of conditions and the following disclaimer.
    * Redistributions in binary form must reproduce the above copyright
      notice, this list of conditions and the following disclaimer in the
      documentation and/or other materials provided with the distribution.
    * Neither the name of the ZETETIC LLC nor the
      names of its contributors may be used to endorse or promote products
      derived from this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY ZETETIC LLC ''AS IS'' AND ANY
EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED
WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL ZETETIC LLC BE LIABLE FOR ANY
DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES
(INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES;
LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND
ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.

SQLCipher · BSD-3-Clause
https://github.com/sqlcipher/sqlcipher/blob/e2a6040f2ae5cfff2b3e08eb3320007d93cdf3fc/LICENSE.md

Copyright (c) 2025, ZETETIC LLC
All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:
    * Redistributions of source code must retain the above copyright
      notice, this list of conditions and the following disclaimer.
    * Redistributions in binary form must reproduce the above copyright
      notice, this list of conditions and the following disclaimer in the
      documentation and/or other materials provided with the distribution.
    * Neither the name of the ZETETIC LLC nor the
      names of its contributors may be used to endorse or promote products
      derived from this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY ZETETIC LLC ''AS IS'' AND ANY
EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED
WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL ZETETIC LLC BE LIABLE FOR ANY
DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES
(INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES;
LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND
ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.

LibTomCrypt
https://github.com/sqlcipher/libtomcrypt/blob/476a9579ae94f32b9ea9e2747bfb04b302370259/LICENSE

LibTomCrypt is licensed under DUAL licensing terms.

Choose and use the license of your needs.

[LICENSE #1]

LibTomCrypt is public domain.  As should all quality software be.

Tom St Denis

[/LICENSE #1]

Selected alternative: License #1 (public domain).

Apache Cordova Android 14.0.1 · NOTICE
https://github.com/apache/cordova-android/blob/14.0.1/NOTICE

Apache Cordova
Copyright 2015-2020 The Apache Software Foundation

This product includes software developed at
The Apache Software Foundation (http://www.apache.org/).

Apache Cordova Android 14.0.1 · Apache-2.0
https://github.com/apache/cordova-android/blob/14.0.1/LICENSE


                                 Apache License
                           Version 2.0, January 2004
                        http://www.apache.org/licenses/

   TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION

   1. Definitions.

      "License" shall mean the terms and conditions for use, reproduction,
      and distribution as defined by Sections 1 through 9 of this document.

      "Licensor" shall mean the copyright owner or entity authorized by
      the copyright owner that is granting the License.

      "Legal Entity" shall mean the union of the acting entity and all
      other entities that control, are controlled by, or are under common
      control with that entity. For the purposes of this definition,
      "control" means (i) the power, direct or indirect, to cause the
      direction or management of such entity, whether by contract or
      otherwise, or (ii) ownership of fifty percent (50%) or more of the
      outstanding shares, or (iii) beneficial ownership of such entity.

      "You" (or "Your") shall mean an individual or Legal Entity
      exercising permissions granted by this License.

      "Source" form shall mean the preferred form for making modifications,
      including but not limited to software source code, documentation
      source, and configuration files.

      "Object" form shall mean any form resulting from mechanical
      transformation or translation of a Source form, including but
      not limited to compiled object code, generated documentation,
      and conversions to other media types.

      "Work" shall mean the work of authorship, whether in Source or
      Object form, made available under the License, as indicated by a
      copyright notice that is included in or attached to the work
      (an example is provided in the Appendix below).

      "Derivative Works" shall mean any work, whether in Source or Object
      form, that is based on (or derived from) the Work and for which the
      editorial revisions, annotations, elaborations, or other modifications
      represent, as a whole, an original work of authorship. For the purposes
      of this License, Derivative Works shall not include works that remain
      separable from, or merely link (or bind by name) to the interfaces of,
      the Work and Derivative Works thereof.

      "Contribution" shall mean any work of authorship, including
      the original version of the Work and any modifications or additions
      to that Work or Derivative Works thereof, that is intentionally
      submitted to Licensor for inclusion in the Work by the copyright owner
      or by an individual or Legal Entity authorized to submit on behalf of
      the copyright owner. For the purposes of this definition, "submitted"
      means any form of electronic, verbal, or written communication sent
      to the Licensor or its representatives, including but not limited to
      communication on electronic mailing lists, source code control systems,
      and issue tracking systems that are managed by, or on behalf of, the
      Licensor for the purpose of discussing and improving the Work, but
      excluding communication that is conspicuously marked or otherwise
      designated in writing by the copyright owner as "Not a Contribution."

      "Contributor" shall mean Licensor and any individual or Legal Entity
      on behalf of whom a Contribution has been received by Licensor and
      subsequently incorporated within the Work.

   2. Grant of Copyright License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      copyright license to reproduce, prepare Derivative Works of,
      publicly display, publicly perform, sublicense, and distribute the
      Work and such Derivative Works in Source or Object form.

   3. Grant of Patent License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      (except as stated in this section) patent license to make, have made,
      use, offer to sell, sell, import, and otherwise transfer the Work,
      where such license applies only to those patent claims licensable
      by such Contributor that are necessarily infringed by their
      Contribution(s) alone or by combination of their Contribution(s)
      with the Work to which such Contribution(s) was submitted. If You
      institute patent litigation against any entity (including a
      cross-claim or counterclaim in a lawsuit) alleging that the Work
      or a Contribution incorporated within the Work constitutes direct
      or contributory patent infringement, then any patent licenses
      granted to You under this License for that Work shall terminate
      as of the date such litigation is filed.

   4. Redistribution. You may reproduce and distribute copies of the
      Work or Derivative Works thereof in any medium, with or without
      modifications, and in Source or Object form, provided that You
      meet the following conditions:

      (a) You must give any other recipients of the Work or
          Derivative Works a copy of this License; and

      (b) You must cause any modified files to carry prominent notices
          stating that You changed the files; and

      (c) You must retain, in the Source form of any Derivative Works
          that You distribute, all copyright, patent, trademark, and
          attribution notices from the Source form of the Work,
          excluding those notices that do not pertain to any part of
          the Derivative Works; and

      (d) If the Work includes a "NOTICE" text file as part of its
          distribution, then any Derivative Works that You distribute must
          include a readable copy of the attribution notices contained
          within such NOTICE file, excluding those notices that do not
          pertain to any part of the Derivative Works, in at least one
          of the following places: within a NOTICE text file distributed
          as part of the Derivative Works; within the Source form or
          documentation, if provided along with the Derivative Works; or,
          within a display generated by the Derivative Works, if and
          wherever such third-party notices normally appear. The contents
          of the NOTICE file are for informational purposes only and
          do not modify the License. You may add Your own attribution
          notices within Derivative Works that You distribute, alongside
          or as an addendum to the NOTICE text from the Work, provided
          that such additional attribution notices cannot be construed
          as modifying the License.

      You may add Your own copyright statement to Your modifications and
      may provide additional or different license terms and conditions
      for use, reproduction, or distribution of Your modifications, or
      for any such Derivative Works as a whole, provided Your use,
      reproduction, and distribution of the Work otherwise complies with
      the conditions stated in this License.

   5. Submission of Contributions. Unless You explicitly state otherwise,
      any Contribution intentionally submitted for inclusion in the Work
      by You to the Licensor shall be under the terms and conditions of
      this License, without any additional terms or conditions.
      Notwithstanding the above, nothing herein shall supersede or modify
      the terms of any separate license agreement you may have executed
      with Licensor regarding such Contributions.

   6. Trademarks. This License does not grant permission to use the trade
      names, trademarks, service marks, or product names of the Licensor,
      except as required for reasonable and customary use in describing the
      origin of the Work and reproducing the content of the NOTICE file.

   7. Disclaimer of Warranty. Unless required by applicable law or
      agreed to in writing, Licensor provides the Work (and each
      Contributor provides its Contributions) on an "AS IS" BASIS,
      WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or
      implied, including, without limitation, any warranties or conditions
      of TITLE, NON-INFRINGEMENT, MERCHANTABILITY, or FITNESS FOR A
      PARTICULAR PURPOSE. You are solely responsible for determining the
      appropriateness of using or redistributing the Work and assume any
      risks associated with Your exercise of permissions under this License.

   8. Limitation of Liability. In no event and under no legal theory,
      whether in tort (including negligence), contract, or otherwise,
      unless required by applicable law (such as deliberate and grossly
      negligent acts) or agreed to in writing, shall any Contributor be
      liable to You for damages, including any direct, indirect, special,
      incidental, or consequential damages of any character arising as a
      result of this License or out of the use or inability to use the
      Work (including but not limited to damages for loss of goodwill,
      work stoppage, computer failure or malfunction, or any and all
      other commercial damages or losses), even if such Contributor
      has been advised of the possibility of such damages.

   9. Accepting Warranty or Additional Liability. While redistributing
      the Work or Derivative Works thereof, You may choose to offer,
      and charge a fee for, acceptance of support, warranty, indemnity,
      or other liability obligations and/or rights consistent with this
      License. However, in accepting such obligations, You may act only
      on Your own behalf and on Your sole responsibility, not on behalf
      of any other Contributor, and only if You agree to indemnify,
      defend, and hold each Contributor harmless for any liability
      incurred by, or claims asserted against, such Contributor by reason
      of your accepting any such warranty or additional liability.

   END OF TERMS AND CONDITIONS

   APPENDIX: How to apply the Apache License to your work.

      To apply the Apache License to your work, attach the following
      boilerplate notice, with the fields enclosed by brackets "[]"
      replaced with your own identifying information. (Don't include
      the brackets!)  The text should be enclosed in the appropriate
      comment syntax for the file format. We also recommend that a
      file or class name and description of purpose be included on the
      same "printed page" as the copyright notice for easier
      identification within third-party archives.

   Copyright 2015-2024 Apache Cordova

   Licensed under the Apache License, Version 2.0 (the "License");
   you may not use this file except in compliance with the License.
   You may obtain a copy of the License at

       http://www.apache.org/licenses/LICENSE-2.0

   Unless required by applicable law or agreed to in writing, software
   distributed under the License is distributed on an "AS IS" BASIS,
   WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   See the License for the specific language governing permissions and
   limitations under the License.
`

const root = fileURLToPath(new URL('../', import.meta.url))
const read = (...parts) => readFileSync(join(root, ...parts), 'utf8')
const lock = JSON.parse(read('package-lock.json')).packages
const out = join(root, 'public/notices/THIRD_PARTY.txt')
const sqliteGradle = read('node_modules/@capacitor-community/sqlite/android/build.gradle')
const capGradle = read('node_modules/@capacitor/android/capacitor/build.gradle')
if (!sqliteGradle.includes('net.zetetic:sqlcipher-android:4.17.0@aar') ||
    !capGradle.includes("cordovaAndroidVersion : '14.0.1'")) {
  throw new Error('原生依赖已变化，请核对 SQLCipher、Cordova 与其子模块的许可。')
}
const variables = join(root, 'android/variables.gradle')
if (existsSync(variables) && !/cordovaAndroidVersion\s*=\s*['"]14\.0\.1['"]/.test(readFileSync(variables, 'utf8'))) {
  throw new Error('请重新核对 Android 工程指定的 Cordova 版本。')
}

const entries = new Map()
for (const [dir, meta] of Object.entries(lock)) {
  // Exclude development tooling and OS-specific optional build executables.
  if (!dir || meta.dev || meta.devOptional || meta.optional) continue
  const pkg = JSON.parse(read(dir, 'package.json'))
  if (pkg.version !== meta.version) throw new Error('安装版本不匹配，请重新安装依赖。' + dir)
  const label = pkg.name + '@' + pkg.version
  if (entries.has(label)) continue
  const licenseFile = readdirSync(join(root, dir)).find(f => /^licen[cs]e(\.|$)/i.test(f))
  let license = ''
  let type = pkg.license || meta.license
  if (licenseFile) license = read(dir, licenseFile)
  else if (pkg.name === 'isarray') {
    license = (read(dir, 'README.md').split('## License')[1] || '')
      .replaceAll('&lt;', '<').replaceAll('&gt;', '>')
  }
  if (pkg.name === 'jszip') {
    // The package offers MIT or GPLv3. Use its MIT alternative.
    type = 'MIT'
    license = license.split('GPL version 3')[0]
  }
  if (pkg.name === 'pako') {
    const zlibNotice = read(dir, 'lib/zlib/deflate.js').match(/\/\/ \(C\) 1995[\s\S]+?source distribution\./)?.[0]
    if (!zlibNotice) throw new Error('缺少 pako 的 zlib 许可。')
    license += '\n' + zlibNotice + '\n'
  }
  if (pkg.name === 'tslib') license += '\n' + read(dir, 'CopyrightNotice.txt')
  if (!type || license.trim().length < 300) throw new Error('缺少第三方许可。' + label)
  entries.set(label, { type, license: license.trim() })
}

const direct = Object.keys(lock[''].dependencies)
for (const name of direct) {
  const label = name + '@' + lock['node_modules/' + name].version
  if (!entries.has(label)) throw new Error('应用依赖未收录。' + label)
}
const names = [...entries.keys()].sort()
const notices = [
  '字记 · 第三方组件与授权',
  '应用直接依赖',
  direct.map(name => {
    const label = name + '@' + lock['node_modules/' + name].version
    return label + ' · ' + entries.get(label).type
  }).join('\n'),
  '字形数据与来源',
  'hanzi-writer-data@' + lock['node_modules/hanzi-writer-data'].version +
    ' · Arphic Public License\nhttps://github.com/chanind/hanzi-writer-data\n' +
    '原始授权文件随字库保存在 hanzi/ARPHICPL.TXT。',
  read('node_modules/hanzi-writer/COPYING.md'),
  read('node_modules/hanzi-writer-data/ARPHICPL.TXT'),
  'Android 原生组件',
  'AndroidX · Apache License 2.0\nhttps://source.android.com/docs/setup/about/licenses\n' +
    'Activity、AppCompat、Biometric、CoordinatorLayout、Core、Core Splashscreen、Fragment、Room、Security Crypto、SQLite、WebKit\n' +
    'Apache License 2.0 全文与 Apache Cordova 授权一并列于下方。',
  'SQLite · Public Domain\nhttps://sqlite.org/copyright.html',
  nativeNotices,
  'JavaScript 依赖许可',
  '以下清单按安装锁文件收录应用依赖与其间接依赖，部分辅助模块只参与构建。相同的许可文本合并列出。',
]
const groups = new Map()
for (const label of names) {
  const { type, license } = entries.get(label)
  if (!groups.has(license)) groups.set(license, [])
  groups.get(license).push(label + ' · ' + type)
}
for (const [license, labels] of groups) {
  notices.push('─'.repeat(36) + '\n' + labels.join('\n') + '\n\n' + license)
}
const output = notices.join('\n\n') + '\n'
mkdirSync(join(root, 'public/notices'), { recursive: true })
if (!existsSync(out) || readFileSync(out, 'utf8') !== output) writeFileSync(out, output)
console.log('已生成第三方授权说明，共 ' + names.length + ' 个 npm 依赖版本，另列字库与主要原生依赖。')
