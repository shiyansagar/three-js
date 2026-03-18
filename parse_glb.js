import fs from 'fs';
try {
  const buffer = fs.readFileSync('public/office_scene.glb');
  const jsonLen = buffer.readUInt32LE(12);
  const jsonString = buffer.toString('utf8', 20, 20 + jsonLen);
  const json = JSON.parse(jsonString);
  
  console.log('--- CAMERAS ---');
  console.log(JSON.stringify(json.cameras, null, 2));
  
  console.log('\n--- CAMERA NODES ---');
  const camNodes = json.nodes.filter(n => n.camera !== undefined);
  console.log(JSON.stringify(camNodes, null, 2));
} catch (err) {
  console.error(err);
}
