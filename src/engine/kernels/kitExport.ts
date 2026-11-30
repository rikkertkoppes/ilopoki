import type { FabricationPart, MoldKit } from '../types';
import { fabricationMesh } from './sheets';
import { binarySTL } from './stl';

export type ZipEntry = [string, Uint8Array<ArrayBuffer>];

const encoder = new TextEncoder();
const crcTable = Array.from({ length: 256 }, (_, n) => {
    for (let i = 0; i < 8; i++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
    return n >>> 0;
});

function checksum(bytes: Uint8Array<ArrayBuffer>) {
    let crc = 0xffffffff;
    for (const b of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ b) & 255];
    return (crc ^ 0xffffffff) >>> 0;
}

// Store each independently printable STL as one entry in a standard ZIP.
export function zip(files: ZipEntry[]): Blob {
    const chunks = [],
        directory = [];
    let offset = 0,
        size = 0;
    for (const [name, bytes] of files) {
        const label = encoder.encode(name),
            crc = checksum(bytes);
        const local = new Uint8Array(30 + label.length),
            v = new DataView(local.buffer);
        v.setUint32(0, 0x04034b50, true);
        v.setUint16(4, 20, true);
        v.setUint32(14, crc, true);
        v.setUint32(18, bytes.length, true);
        v.setUint32(22, bytes.length, true);
        v.setUint16(26, label.length, true);
        local.set(label, 30);
        chunks.push(local, bytes);
        const entry = new Uint8Array(46 + label.length),
            d = new DataView(entry.buffer);
        d.setUint32(0, 0x02014b50, true);
        d.setUint16(4, 20, true);
        d.setUint16(6, 20, true);
        d.setUint32(16, crc, true);
        d.setUint32(20, bytes.length, true);
        d.setUint32(24, bytes.length, true);
        d.setUint16(28, label.length, true);
        d.setUint32(42, offset, true);
        entry.set(label, 46);
        directory.push(entry);
        size += entry.length;
        offset += local.length + bytes.length;
    }
    const end = new Uint8Array(22),
        d = new DataView(end.buffer);
    d.setUint32(0, 0x06054b50, true);
    d.setUint16(8, files.length, true);
    d.setUint16(10, files.length, true);
    d.setUint32(12, size, true);
    d.setUint32(16, offset, true);
    return new Blob([...chunks, ...directory, end], {
        type: 'application/zip',
    });
}

export function moldFiles(kit: MoldKit, forms: boolean): ZipEntry[] {
    const list = forms ? kit.forms : kit.parts;
    const guide = [
        'ilo poki · SLIP CASTING  |  All dimensions in millimetres',
        '',
        'Make each numbered side in its own casting form. Sheet STLs lie flat on Z=0. Matching SVG outlines use millimetres at 1:1 scale without kerf compensation. Use ' +
            kit.tool +
            ' mm stock. Assemble the facets in numbered order and seal the outside corner joints.',
        'Registration holes are ' +
            kit.holeDiameter +
            ' mm in diameter. Before pouring, fit a retainer through each floor from the outside and seat its matching embed on the plaster side. Check your hardware against the sheet thickness and a test hole.',
        'Fit two removable 6 mm dowels through the floor and two through the top frame into each liner. Dry-fit the top dowels through the reservoir into the liner, then glue the matching numbered reservoir and liner together. Keep adhesive out of the bores and withdraw the dowels before demolding. Print the reservoir mouth-down and the liner on its radial cut face as oriented in the STLs. Set infill and wall count in the slicer and check stiffness and sealing on the first print.',
        'First trial: print one numbered side set in rigid PLA. Finish the vase-facing liner and test your plaster-compatible parting agent on a small sample of the finished print.',
        'On a level support, assemble each numbered liner, polygonal outer wall, floor and end panels. Fit the numbered base rims around the base-pattern floor. Secure the assemblies externally, seal the seams and check for leaks before pouring.',
        'Use the pottery-plaster supplier’s water ratio and demold schedule. Pour gently into a low corner. Once the plaster has handling strength, support it while removing the outer wall, end panels and floor.',
        'Hold the liner still and translate the gypsum piece along its outward radial pull vector below. Avoid twisting across ribs or levering against registration keys. If it catches, stop and inspect the contact area.',

        ...(kit.forms.some((p) => p.name === 'base-foot-pattern')
            ? [
                  'The base-pattern floor has a central opening. Seat base-foot-pattern.stl from below for an integral plaster foot. For a separate puck, seat base-floor-blank.stl instead, seal the joint and cast the flat plate. Print base-puck.stl with its flat bonding face on the bed, or use base-foot-pattern.stl to cast a separate gypsum puck. Fill that pattern to its lip. Dry-fit the puck with the numbered sides seated on the base, mark its position and slope orientation, then glue its flat face to the finished base plate.',
              ]
            : []),
        'Cast the base inverted on its patterned floor using the numbered base rims. The flat exposed pour face becomes the underside. Remove the rims and floor, then turn the base over.',
        'After setting, release the retainers and remove the sheets. Finish the mating faces flat before fitting matching natches and spacers in the cast-in embeds.',
        'Lower the walls vertically onto their pins. Slide the printed alignment collar down over the assembled upper perimeter and strap the mold. The collar leaves the pour and drain opening clear.',
        'For release, support the mold, remove straps and lift the collar straight up. Lower the base until the pins clear the wall bushings. Pull each unkeyed side outward along its numbered vector.',
        ...kit.parts.map(
            (p) =>
                p.name +
                ' pull vector: ' +
                p.direction.map((x) => x.toFixed(3)).join(', '),
        ),
        '',
        'Thickness in the model is a design target. The drain-casting mold follows the vessel exterior. No firing-shrinkage compensation is applied.',
        'Prototype and dry-fit the keys, joinery and release motion before a full pour. Print orientation and securing hardware are user-selected.',
    ].join('\n');
    return [
        ['assembly.txt', encoder.encode(guide)],
        ...list
            .filter((p) => p.svg)
            .map<ZipEntry>((p) => [p.name + '.svg', encoder.encode(p.svg)]),
        ...list.map<ZipEntry>((p) => [p.name + '.stl', stlBytes(p)]),
    ];
}

function stlBytes(part: FabricationPart) {
    const buffer = binarySTL([fabricationMesh(part)]);
    if (!buffer)
        throw new Error(
            `Fabrication part "${part.name}" contains no printable triangles.`,
        );
    return new Uint8Array(buffer);
}

export function moldZip(kit: MoldKit, forms: boolean): Blob {
    return zip(moldFiles(kit, forms));
}
