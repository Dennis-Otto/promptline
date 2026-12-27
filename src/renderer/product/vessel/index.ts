/**
 * A mug, a tumbler, a bottle or a glass with the design round it, as a product picture
 * shows it: the body turned round its axis, glazed, coated, of bare metal or of clear
 * glass, its inside and its handle, and the design on it as the machine leaves it:
 * printed in its colours, frosted into glass, or bare metal where the laser takes the
 * coat off. It needs the page, as the e2e test covers it.
 */
import {
  BackSide,
  Color,
  FrontSide,
  Group,
  type Material,
  Mesh,
  MeshPhysicalMaterial,
  type MeshPhysicalMaterialParameters,
  type Object3D,
  type Side,
  Vector3,
} from "three";
import type { VesselScene } from "../../../shared/product/scene.ts";
import {
  type Faced,
  profile,
  revolved,
  swept,
} from "../../../shared/product/shapes.ts";
import { vesselShape } from "../../../shared/product/vessel.ts";
import type { ProductBackground } from "../../../shared/solid/product.ts";
import { colourMap, marksOn } from "../faces/index.ts";
import { boxCorners } from "../plates/index.ts";
import { geometryOf, type Subject, type Tools } from "../studio/index.ts";

/** How far the design lies off the wall, in mm: enough that the wall never shows through it. */
const OFF = 0.06;

/** What frosted glass takes of the light before a light ground. */
export const FROST_BY_DAY = "#a3b0b6";

/** The colour of bare steel. */
const STEEL = "#c3c7cb";

/**
 * Clear glass: hardly there where one looks straight through it, and darker towards
 * its edges, where one looks along its wall, as before a light background; lighter
 * instead in the dark. What stands round it mirrors in it over all of that.
 */
export function glassMaterial(
  side: Side,
  {
    dark,
    least,
    most,
    shine = 1,
    tint,
  }: {
    readonly dark: boolean;
    /** How much of it shows straight through, and at its edges, from 0 to 1. */
    readonly least: number;
    readonly most: number;
    /** How brightly it mirrors. */
    readonly shine?: number;
    /** Its colour at its edges. */
    readonly tint?: string;
  },
): MeshPhysicalMaterial {
  const material = new MeshPhysicalMaterial({
    color: "#ffffff",
    roughness: 0.03,
    metalness: 0,
    ior: 1.5,
    transparent: true,
    depthWrite: false,
    side,
  });
  const uniforms = {
    glassTint: { value: new Color(tint ?? (dark ? "#dfeaf2" : "#4d5c60")) },
    glassLeast: { value: least },
    glassMost: { value: most },
    glassShine: { value: shine },
    // The even light of the walls all round, which lies over each layer as a veil.
    glassVeil: { value: dark ? 0.004 : 0.034 },
    glassLine: { value: dark ? 0 : 0.72 },
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "void main() {",
        `uniform vec3 glassTint;
uniform float glassLeast;
uniform float glassMost;
uniform float glassShine;
uniform float glassVeil;
uniform float glassLine;
void main() {`,
      )
      .replace(
        "#include <opaque_fragment>",
        `float along = 1.0 - abs( dot( normalize( normal ), normalize( vViewPosition ) ) );
// Two falls: a faint one over the bend of the wall, and a clear line at its very edge.
float seen = glassLeast + ( glassMost - glassLeast ) * mix( pow( along, 2.4 ), pow( along, 9.0 ), glassLine );
vec3 mirrored = max( reflectedLight.indirectSpecular - glassVeil, vec3( 0.0 ) ) * glassShine;
float light = max( mirrored.r, max( mirrored.g, mirrored.b ) );
float whole = clamp( seen + light * ( 1.0 - seen ), 0.0001, 1.0 );
gl_FragColor = vec4( ( glassTint * seen + mirrored ) / whole, whole );`,
      );
  };
  return material;
}

/** A vessel with the design round it. */
export async function vesselSubject(
  scene: VesselScene,
  background: ProductBackground,
  /** The heading of the camera, by which a second one stands beside it. */
  yaw: number,
  { kept, anisotropy, most, pictureSource }: Tools,
): Promise<Subject> {
  const { vessel, face } = scene;
  const shape = vesselShape(vessel);
  const glass = vessel.body === "glass";
  const dark = background === "dark";
  const meshes: Mesh[] = [];
  const add = (
    points: readonly Faced[] | null,
    material: Material,
    order: number,
    mesh = new Mesh(
      kept(geometryOf(revolved(points as readonly Faced[]))),
      material,
    ),
  ) => {
    mesh.renderOrder = order;
    mesh.castShadow = !glass;
    mesh.receiveShadow = !glass;
    meshes.push(mesh);
    return mesh;
  };
  const physical = (parameters: MeshPhysicalMaterialParameters) =>
    kept(new MeshPhysicalMaterial(parameters));
  // The body and its inside, and where the wall is glass, the far side before the near one.
  const handles: Mesh[] = [];
  if (glass) {
    const glassy = (side: Side, share: number) =>
      kept(
        glassMaterial(side, {
          dark,
          least: (dark ? 0.018 : 0.012) * share,
          most: (dark ? 0.62 : 1) * share,
        }),
      );
    for (const { part, profile: points } of shape.pieces) {
      if (part === "outside") {
        add(points, glassy(BackSide, 0.7), 1);
        add(points, glassy(FrontSide, 1), 8);
      } else if (part === "inside") {
        add(points, glassy(FrontSide, 0.55), 3);
        add(points, glassy(BackSide, 0.55), 5);
      }
    }
  } else {
    const body =
      vessel.body === "ceramic"
        ? // A glaze: smooth over its own colour. A clear coat of its own over it would
          // leave dark dots along the edges.
          physical({ color: scene.colour, roughness: 0.1 })
        : scene.bare
          ? physical({ color: STEEL, metalness: 1, roughness: 0.3 })
          : physical({ color: scene.colour, roughness: 0.46 });
    for (const { part, profile: points } of shape.pieces) {
      if (part === "outside") {
        add(points, body, 0);
      } else if (part === "inside") {
        add(points, body, 0);
      }
    }
    if (shape.handle) {
      const { path, wide, thick } = shape.handle;
      handles.push(
        add(
          null,
          body,
          0,
          new Mesh(kept(geometryOf(swept(path, Math.PI, wide, thick))), body),
        ),
      );
    }
  }
  for (const { part, profile: points } of shape.pieces) {
    if (part === "metal") {
      add(
        points,
        physical({ color: STEEL, metalness: 1, roughness: 0.27 }),
        glass ? 6 : 0,
      );
    }
  }
  if (glass && shape.handle) {
    const { path, wide, thick } = shape.handle;
    const geometry = kept(geometryOf(swept(path, Math.PI, wide, thick)));
    for (const [side, share] of [
      [BackSide, 0.5],
      [FrontSide, 1],
    ] as const) {
      const material = kept(
        glassMaterial(side, { dark, least: 0.03 * share, most: 0.6 * share }),
      );
      handles.push(add(null, material, 9, new Mesh(geometry, material)));
    }
  }
  // The design on the wall, all round but where the handle stands.
  if (face.layers.length > 0) {
    const room = (vessel.handle * Math.PI) / 360;
    const round = Math.PI * 2 - room * 2;
    // As sharp as the picture shows it: twice as fine as the face of a plate.
    const density = Math.min(
      16,
      (most * 2) / Math.max(face.width, face.height),
    );
    const marks = await marksOn(
      {
        layers: face.layers,
        width: face.width,
        height: face.height,
        pixels: [
          Math.max(1, Math.round(face.width * density)),
          Math.max(1, Math.round(face.height * density)),
        ],
        name: "the vessel",
        burnt: new Set(face.burnt),
        burn: scene.engrave,
      },
      pictureSource,
    );
    const map = kept(colourMap(marks, anisotropy));
    const [low, high] = shape.design;
    const wall = profile([
      { at: [low[0] + OFF, low[1]] },
      { at: [high[0] + OFF, high[1]] },
    ]);
    const geometry = kept(
      geometryOf(revolved(wall, -Math.PI + room, -Math.PI + room + round)),
    );
    const drawn = (side: Side): MeshPhysicalMaterial =>
      physical({
        map,
        transparent: true,
        depthWrite: false,
        side,
        ...(scene.engraved
          ? glass
            ? // Frosted: it scatters the light, whatever lies behind it.
              // Before a light ground it shows darker than that, as it holds light back.
              {
                roughness: 0.95,
                specularIntensity: 0.3,
                color: dark ? "#ffffff" : FROST_BY_DAY,
              }
            : vessel.body === "steel" && !scene.bare
              ? { metalness: 1, roughness: 0.4 }
              : { roughness: 0.8, specularIntensity: 0.4 }
          : // Ink that the lamp cured: a soft gloss of its own.
            { roughness: 0.3 }),
      });
    if (glass) {
      // The far side through the glass first.
      add(null, drawn(BackSide), 2, new Mesh(geometry, drawn(BackSide)));
    }
    const near = drawn(FrontSide);
    add(null, near, 7, new Mesh(geometry, near)).castShadow = false;
  }
  const { radius, height } = shape;
  const grip = shape.handle
    ? Math.max(...shape.handle.path.map(([r]) => r)) + shape.handle.thick
    : radius;
  const wide = shape.handle?.wide ?? 0;
  const corners = [
    // Round the rim and the foot, as the camera sees them, not the box round them.
    ...shape.pieces.flatMap(({ profile: points }) => {
      const at = points.map((point) => point.at);
      return [0, height].flatMap((level) => {
        const across = Math.max(
          ...at
            .filter(([, z]) => Math.abs(z - level) < height * 0.12)
            .map(([r]) => r),
          0,
        );
        return across > 0 ? ringOf(across, level) : [];
      });
    }),
    ...ringOf(radius, height / 2),
    ...(shape.handle
      ? boxCorners([-wide, 0, height * 0.3], [wide, grip, height * 0.8])
      : []),
  ];
  const objects: Object3D[] = [...meshes];
  if (scene.second !== null) {
    // Behind it and to the right, as the camera sees them.
    const turned = (scene.second * Math.PI) / 180;
    const beside = new Vector3(radius * 1.78, radius * 1.95, 0).applyAxisAngle(
      new Vector3(0, 0, 1),
      -yaw,
    );
    const other = new Group();
    other.add(...meshes.map((mesh) => mesh.clone()));
    other.rotation.z = -yaw - turned;
    other.position.copy(beside);
    other.updateMatrixWorld(true);
    objects.push(other);
    corners.push(
      ...corners.map((corner) =>
        corner.clone().applyMatrix4(other.matrixWorld),
      ),
    );
  }
  return {
    objects,
    contact: glass ? 0.2 : 0.62,
    band: height * 0.08,
    upright: true,
    light: "lamps",
    lay: () => corners,
    seen: (eye: Vector3) => {
      // The handle of a glass before its wall or behind it, as it stands to the camera.
      if (glass) {
        for (const handle of handles) {
          handle.renderOrder = eye.y > 0 ? 9 : 0;
        }
      }
    },
    ...(dark ? { mirrored: glass ? 0.22 : 0.13 } : {}),
  };
}

/** Points round a ring of a radius at a height. */
function ringOf(radius: number, height: number): Vector3[] {
  return Array.from({ length: 16 }, (_, at) => {
    const angle = (at / 16) * 2 * Math.PI;
    return boxCorners(
      [Math.sin(angle) * radius, -Math.cos(angle) * radius, height],
      [0, 0, 0],
    )[0] as Vector3;
  });
}
