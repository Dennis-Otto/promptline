/**
 * A body of the design that SolidCraft has open, as a model of triangles, which
 * papercraft unfolds: by its name, or the only one where none is named. SolidCraft
 * gives its points in mm in the frame of its component.
 */
import { DocumentError } from "../../shared/document/model.ts";
import type { Mesh, Vec3 } from "../../shared/papercraft/mesh.ts";
import type { Solidcraft } from "./link.ts";

/** The model of a body of SolidCraft's open design; a DocumentError where there is none of that name, or several and none named. */
export async function bodyMesh(
  link: Pick<Solidcraft, "command">,
  body: string | undefined,
): Promise<Mesh> {
  const measured = await link.command("inspect.measure");
  const bodies = (
    (measured.data as { bodies?: { name?: unknown }[] } | null)?.bodies ?? []
  ).flatMap((each) => (typeof each.name === "string" ? [each.name] : []));
  const name =
    body ?? (bodies.length === 1 ? (bodies[0] as string) : undefined);
  if (name === undefined || !bodies.includes(name)) {
    throw new DocumentError(
      bodies.length === 0
        ? "SolidCraft's open design has no body."
        : `Name one body of SolidCraft's open design: ${bodies.join(", ")}.`,
    );
  }
  const reply = await link.command("model.mesh", { body: name });
  const data = (reply.data ?? {}) as {
    positions?: unknown;
    triangles?: unknown;
  };
  const numbers = (value: unknown, count: number) =>
    Array.isArray(value) &&
    value.every(
      (each) =>
        Array.isArray(each) &&
        each.length === count &&
        each.every((n) => typeof n === "number" && Number.isFinite(n)),
    );
  if (!numbers(data.positions, 3) || !numbers(data.triangles, 3)) {
    throw new DocumentError(`SolidCraft gave no model of the body ${name}.`);
  }
  const positions = data.positions as Vec3[];
  return {
    positions,
    triangles: (data.triangles as [number, number, number][])
      .filter((corners) =>
        corners.every(
          (at) => Number.isInteger(at) && at >= 0 && at < positions.length,
        ),
      )
      .map((corners) => ({ corners })),
  };
}
