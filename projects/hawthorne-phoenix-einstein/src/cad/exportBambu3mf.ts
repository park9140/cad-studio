import JSZip from 'jszip';
import type { PrinterProfileId, ThreeMfMeshPart } from '@cad-studio/cad-core';
import { P3C_BASE_PROJECT_SETTINGS } from './p3cProjectSettings';
import type { PrintFilamentMaterial } from './params';

export interface BambuTwoColorOptions {
  printerProfile: PrinterProfileId;
  filamentMaterial: PrintFilamentMaterial;
  layerHeightMm: number;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function normalizeHex6(hex: string): string {
  const clean = hex.trim().replace('#', '').slice(0, 6).toUpperCase();
  return clean.length === 6 ? `#${clean}` : '#888888';
}

function serializeMeshObjectXml(id: number, uuid: string, part: ThreeMfMeshPart): { xml: string; faceCount: number } {
  // Weld vertices by rounded position (0.0001 mm). `toBufferGeometryData` splits sharp-edge
  // normals into unshared vertices, which breaks Bambu Studio's indexed 3MF manifold reader!
  const vMap = new Map<string, number>();
  const vertLines: string[] = [];
  const remap = new Uint32Array(Math.floor(part.vertices.length / 3));

  for (let i = 0, vi = 0; i < part.vertices.length; i += 3, vi++) {
    const x = part.vertices[i].toFixed(4);
    const y = part.vertices[i + 1].toFixed(4);
    const z = part.vertices[i + 2].toFixed(4);
    const key = `${x},${y},${z}`;
    let idx = vMap.get(key);
    if (idx === undefined) {
      idx = vertLines.length;
      vMap.set(key, idx);
      vertLines.push(`     <vertex x="${x}" y="${y}" z="${z}"/>`);
    }
    remap[vi] = idx;
  }

  const triLines: string[] = [];
  for (let i = 0; i < part.triangles.length; i += 3) {
    const a = remap[part.triangles[i]];
    const b = remap[part.triangles[i + 1]];
    const c = remap[part.triangles[i + 2]];
    if (a === b || b === c || c === a) continue;
    triLines.push(`     <triangle v1="${a}" v2="${b}" v3="${c}"/>`);
  }

  return {
    faceCount: triLines.length,
    xml: `  <object id="${id}" p:UUID="${uuid}" type="model">
   <mesh>
    <vertices>
${vertLines.join('\n')}
    </vertices>
    <triangles>
${triLines.join('\n')}
    </triangles>
   </mesh>
  </object>`,
  };
}

/**
 * Generates a self-contained **native Bambu Studio multi-color `.3mf` project**
 * containing **ONE** unified manifold assembly object split into `N` separate selectable color parts
 * (`extruder="1" .. extruder="N"`), with full P3C settings so users can assign filaments or
 * Bambu Mixed Filaments directly in the app.
 */
export async function exportBambuMultiColor3MF(
  parts: ThreeMfMeshPart[],
  assemblyName: string,
  bedCenterOffset: [number, number, number],
  options: BambuTwoColorOptions = {
    printerProfile: 'bambu-p3c',
    filamentMaterial: 'PLA_SNAPSPEED',
    layerHeightMm: 0.08,
  }
): Promise<Blob> {
  const N = parts.length;
  if (N < 1) throw new Error('exportBambuMultiColor3MF requires at least 1 part');
  const zip = new JSZip();

  const colors = parts.map((p) => normalizeHex6(p.colorHex));
  const [tx, ty, tz] = bedCenterOffset;

  const isP3c = options.printerProfile === 'bambu-p3c';
  const isPetg = options.filamentMaterial === 'PETG_HF';
  const lh = options.layerHeightMm;
  const printerModel = isP3c ? 'Bambu Lab P3C' : 'Snapmaker U1';
  const printerSettingsId = isP3c ? 'Bambu Lab P3C 0.4 nozzle' : 'Snapmaker U1 0.4 nozzle';
  const printSettingsId = isP3c
    ? lh <= 0.1
      ? '0.08mm High Quality @BBL P3C'
      : lh <= 0.14
        ? '0.12mm High Quality @BBL P3C'
        : lh <= 0.18
          ? '0.16mm Standard @BBL P3C'
          : lh <= 0.22
            ? '0.20mm Standard @BBL P3C'
            : '0.24mm Standard @BBL P3C'
    : '0.20mm Standard';
  const filType = isPetg ? 'PETG' : 'PLA';
  const filId = isPetg ? 'GFG02' : 'GFA00';
  const filSettingsId = isP3c
    ? isPetg
      ? 'Bambu PETG HF @BBL P3C'
      : 'Bambu PLA Basic @BBL P3C'
    : isPetg
      ? 'Generic PETG HF'
      : 'Generic PLA';
  const filVendor = 'Bambu Lab';
  const lhStr = String(lh);

  const hex4 = (n: number) => n.toString(16).padStart(4, '0');
  const asmObjId = N + 1;
  const uuidAsm = '00000001-61cb-4c03-9d28-80fed5dfa1dc';
  const uuidBuild = '2c7c17d8-22b5-4d84-8835-1976022ea369';
  const uuidItem = '00000003-b1ec-4553-aec9-835e5b724bb4';

  const serialized = parts.map((p, idx) => {
    const id = idx + 1;
    const uuidObj = `0001${hex4(idx)}-81cb-4c03-9d28-80fed5dfa1dc`;
    const uuidComp = `0001${hex4(idx)}-b206-40ff-9872-83e8017abed1`;
    const uuidPart = `a75dfc1d-7519-460f-8104-e2cb5435${hex4(idx + 1)}`;
    const meshRes = serializeMeshObjectXml(id, uuidObj, p);
    return { id, part: p, uuidComp, uuidPart, ...meshRes };
  });
  const totalFaces = serialized.reduce((s, item) => s + item.faceCount, 0);

  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
 <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
 <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>
 <Default Extension="png" ContentType="image/png"/>
 <Default Extension="config" ContentType="application/octet-stream"/>
</Types>`
  );

  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
 <Relationship Target="/3D/3dmodel.model" Id="rel-1" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>
</Relationships>`
  );

  zip.file(
    '3D/_rels/3dmodel.model.rels',
    `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
 <Relationship Target="/3D/Objects/object_1.model" Id="rel-1" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>
</Relationships>`
  );

  zip.file(
    '3D/Objects/object_1.model',
    `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:BambuStudio="http://schemas.bambulab.com/package/2021" xmlns:p="http://schemas.microsoft.com/3dmanufacturing/production/2015/06" requiredextensions="p">
 <metadata name="BambuStudio:3mfVersion">1</metadata>
 <resources>
${serialized.map((s) => s.xml).join('\n')}
 </resources>
 <build/>
</model>`
  );

  const today = new Date().toISOString().slice(0, 10);
  zip.file(
    '3D/3dmodel.model',
    `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:BambuStudio="http://schemas.bambulab.com/package/2021" xmlns:p="http://schemas.microsoft.com/3dmanufacturing/production/2015/06" requiredextensions="p">
 <metadata name="Application">BambuStudio-02.09.02.65</metadata>
 <metadata name="BambuStudio:3mfVersion">1</metadata>
 <metadata name="CreationDate">${today}</metadata>
 <metadata name="ModificationDate">${today}</metadata>
 <metadata name="Title">${escapeXml(assemblyName)}</metadata>
 <resources>
  <object id="${asmObjId}" p:UUID="${uuidAsm}" type="model">
   <components>
${serialized
  .map(
    (s) =>
      `    <component p:path="/3D/Objects/object_1.model" objectid="${s.id}" p:UUID="${s.uuidComp}" transform="1 0 0 0 1 0 0 0 1 0 0 0"/>`
  )
  .join('\n')}
   </components>
  </object>
 </resources>
 <build p:UUID="${uuidBuild}">
  <item objectid="${asmObjId}" p:UUID="${uuidItem}" transform="1 0 0 0 1 0 0 0 1 ${tx.toFixed(4)} ${ty.toFixed(4)} ${tz.toFixed(4)}" printable="1"/>
 </build>
</model>`
  );

  zip.file(
    'Metadata/model_settings.config',
    `<?xml version="1.0" encoding="UTF-8"?>
<config>
  <object id="${asmObjId}">
    <metadata key="name" value="${escapeXml(assemblyName)}"/>
    <metadata key="extruder" value="1"/>
    <metadata face_count="${totalFaces}"/>
${serialized
  .map(
    (s, idx) => `    <part id="${s.id}" subtype="normal_part" uuid="${s.uuidPart}">
      <metadata key="name" value="${escapeXml(s.part.name)}"/>
      <metadata key="matrix" value="1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1"/>
      <metadata key="source_object_id" value="0"/>
      <metadata key="source_volume_id" value="${idx}"/>
      <metadata key="extruder" value="${s.id}"/>
      <mesh_stat face_count="${s.faceCount}" edges_fixed="0" degenerate_facets="0" facets_removed="0" facets_reversed="0" backwards_edges="0"/>
    </part>`
  )
  .join('\n')}
  </object>
  <plate>
    <metadata key="plater_id" value="1"/>
    <metadata key="plater_name" value=""/>
    <metadata key="locked" value="false"/>
    <metadata key="filament_map_mode" value="Auto For Flush"/>
    <metadata key="filament_maps" value="${Array(N).fill('1').join(' ')}"/>
    <metadata key="filament_volume_maps" value="${Array(N).fill('0').join(' ')}"/>
    <model_instance>
      <metadata key="object_id" value="${asmObjId}"/>
      <metadata key="instance_id" value="0"/>
      <metadata key="identify_id" value="8"/>
    </model_instance>
  </plate>
  <assemble>
  </assemble>
</config>
`
  );

  // Clone the full 637-key native Bambu Studio P3C template and expand per-filament arrays cleanly to N slots.
  const projectSettings: Record<string, unknown> = { ...P3C_BASE_PROJECT_SETTINGS };
  for (const [k, v] of Object.entries(projectSettings)) {
    if (!Array.isArray(v)) continue;
    if (v.length === 2) {
      projectSettings[k] = Array.from({ length: N }, (_, i) => (i < v.length ? v[i] : v[0]));
    } else if (v.length === 4 && (k.startsWith('filament_') || k.startsWith('nozzle_temperature'))) {
      projectSettings[k] = Array.from({ length: N * 2 }, (_, i) => v[i % 2]);
    }
  }
  projectSettings.filament_self_index = Array.from({ length: N * 2 }, (_, i) =>
    String(Math.floor(i / 2) + 1)
  );

  const isUltraThin = lh <= 0.12;
  const diffKeys = [
    'elefant_foot_compensation',
    'enable_mixed_color_sublayer',
    'initial_layer_infill_line_width',
    'initial_layer_line_width',
    'initial_layer_print_height',
    'layer_height',
    'slice_closing_radius',
    'wall_generator',
  ];

  Object.assign(projectSettings, {
    from: 'project',
    version: '02.09.02.65',
    printer_model: printerModel,
    printer_settings_id: printerSettingsId,
    print_settings_id: printSettingsId,
    filament_colour: colors,
    default_filament_colour: colors,
    filament_type: Array(N).fill(filType),
    filament_settings_id: Array(N).fill(filSettingsId),
    filament_ids: Array(N).fill(filId),
    filament_vendor: Array(N).fill(filVendor),
    filament_is_mixed: Array(N).fill('0'),
    filament_mixed_components: Array(N).fill(''),
    filament_mixed_gradient: Array(N).fill('0'),
    filament_mixed_gradient_curve: Array(N).fill(''),
    filament_mixed_gradient_per_part: Array(N).fill('0'),
    filament_mixed_gradient_range: Array(N).fill(''),
    filament_mixed_sublayer_ratios: Array(N).fill(''),
    flush_volumes_matrix: Array(N * N).fill('100'),
    flush_volumes_vector: Array(N * 2).fill('140'),
    enable_prime_tower: '1',
    enable_mixed_color_sublayer: '0',
    ...(N >= 3
      ? {
          wipe_tower_x: ['15'],
          wipe_tower_y: ['180'],
          prime_tower_width: '35',
        }
      : {}),
    wall_generator: 'arachne',
    initial_layer_line_width: '0.42',
    initial_layer_infill_line_width: '0.42',
    elefant_foot_compensation: isUltraThin ? '0.04' : '0.1',
    slice_closing_radius: '0.01',
    layer_height: lhStr,
    initial_layer_print_height: lhStr,
    ...(isUltraThin
      ? {
          initial_layer_speed: ['50', '50', '50'],
          initial_layer_infill_speed: ['80', '80', '80'],
          outer_wall_speed: ['60', '60', '60'],
        }
      : {}),
    different_settings_to_system: [
      (isUltraThin
        ? [...diffKeys, 'initial_layer_infill_speed', 'initial_layer_speed', 'outer_wall_speed']
        : diffKeys
      )
        .sort()
        .join(';'),
      ...Array(Math.max(3, N + 1)).fill(''),
    ],
  });
  zip.file('Metadata/project_settings.config', JSON.stringify(projectSettings, null, 2));

  return zip.generateAsync({ type: 'blob' });
}

export async function exportBambuTwoColor3MF(
  parts: [ThreeMfMeshPart, ThreeMfMeshPart],
  assemblyName: string,
  bedCenterOffset: [number, number, number],
  options: BambuTwoColorOptions = {
    printerProfile: 'bambu-p3c',
    filamentMaterial: 'PLA_SNAPSPEED',
    layerHeightMm: 0.08,
  }
): Promise<Blob> {
  return exportBambuMultiColor3MF(parts, assemblyName, bedCenterOffset, options);
}
