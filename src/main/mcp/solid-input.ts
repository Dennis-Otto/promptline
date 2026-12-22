/**
 * A solid of shapes as the tools of the chat take it, for a body inside a crystal and for
 * one that comes apart into layers of a sheet.
 */
import { z } from "zod";
import {
  MOST_MESHES,
  MOST_SHAPES,
  SOLID_SHAPES,
  type SolidNode,
} from "../../shared/crystal/solid.ts";

/** Three numbers of a place or a size. */
export const xyz = z.tuple([z.number(), z.number(), z.number()]);

/** A shape of a solid, as the chat describes it, checked as a whole by solidProblem. */
export const solidInput: z.ZodType<SolidNode> = z.lazy(() =>
  z
    .object({
      shape: z.enum(SOLID_SHAPES),
      r: z.number().optional(),
      r2: z.number().optional(),
      h: z.number().optional(),
      size: z.union([z.number(), xyz]).optional(),
      tube: z.number().optional(),
      depth: z.number().optional(),
      round: z.number().optional(),
      from: xyz.optional(),
      to: xyz.optional(),
      points: z.array(z.tuple([z.number(), z.number()])).optional(),
      of: z.array(solidInput).optional(),
      smooth: z.number().optional(),
      model: z.string().optional(),
      mesh: z.number().int().optional(),
      at: xyz.optional(),
      turn: xyz.optional(),
      mirror: z.enum(["x", "y", "z"]).optional(),
      hollow: z.number().optional(),
    })
    .passthrough(),
) as unknown as z.ZodType<SolidNode>;

/** What the chat reads of a solid. */
export const SOLID_WORDS = `A solid is a tree of shapes in mm, x to the right, y up and z towards the eye, each centred on its own middle: sphere {r}; ellipsoid {size:[x,y,z]}; box {size:[x,y,z], round}; cylinder {r, h, round} standing along y; cone {r at the bottom, r2 at the top (0 for a point), h} along y; torus {r of the ring, tube} facing the eye; capsule {from:[x,y,z], to:[x,y,z], r}; heart {size across, depth, round, as soft as half the depth unless given}; extrude {points:[[x,y],…] of an outline, depth, round}; revolve {points:[[radius,y],…] of a profile turned round y, such as a vase, a cup or a chess piece}; model {model: the id or name of a model of 3D of the drawing, such as one that a picture became, one of a file or a solid of before; size: [x,y,z] or its largest side in mm, as large as it lies in the drawing unless given; mesh: the number, from 0, of one mesh alone of a solid that joins models}, which joins that model with the shapes into one body, without the surfaces where they overlap; and groups union, subtract (the first less the others) and intersect {of:[…], smooth: mm of a soft join}. Each takes at:[x,y,z], turn:[degrees round x, y, z], mirror: "x" (a mirrored copy, for both ears or arms), hollow: wall thickness. At most ${MOST_SHAPES} shapes and ${MOST_MESHES} meshes of models. Every solid is closed on all sides.`;
