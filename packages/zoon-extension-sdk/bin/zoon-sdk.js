#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const { validateManifest } = require('../src/index');

const args = process.argv.slice(2);
const command = args[0];

if (!command || command === '--help' || command === '-h') {
  console.log(`
🚀 Zoon Extension SDK CLI v1.0.0

Usage:
  zoon-sdk init <connector-name>     Create a new certified connector extension template
  zoon-sdk validate <manifest-json>  Validate a connector manifest against C4 specifications
  zoon-sdk version                   Display current SDK version
`);
  process.exit(0);
}

if (command === 'version') {
  console.log('Zoon Extension SDK CLI v1.0.0');
  process.exit(0);
}

if (command === 'init') {
  const name = args[1] || 'my-custom-connector';
  const manifest = {
    connector_id: `conn-dev-${name.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
    name: name,
    version: 'v1.0.0',
    developer_org_id: 'dev-org-my-company',
    system_type: 'CUSTOM_CERTIFIED',
    supported_entities: ['EntityA', 'EntityB'],
    entry_point: 'src/index.ts',
    permissions_requested: ['READ_ENTITY'],
  };

  const targetPath = path.join(process.cwd(), 'zoon-connector.json');
  fs.writeFileSync(targetPath, JSON.stringify(manifest, null, 2));
  console.log(`✅ Certified connector manifest initialized at: ${targetPath}`);
  process.exit(0);
}

if (command === 'validate') {
  const filePath = args[1];
  if (!filePath) {
    console.error('❌ Error: Please specify the path to manifest JSON file.');
    process.exit(1);
  }

  try {
    const raw = fs.readFileSync(path.resolve(filePath), 'utf-8');
    const json = JSON.parse(raw);
    const result = validateManifest(json);

    if (result.valid) {
      console.log('✅ Connector Manifest is 100% VALID according to Zoon C4 Specification.');
      process.exit(0);
    } else {
      console.error('❌ Validation Failed:');
      result.errors.forEach(e => console.error(`  - ${e}`));
      process.exit(1);
    }
  } catch (err) {
    console.error(`❌ Error reading or parsing file '${filePath}':`, err.message);
    process.exit(1);
  }
}
