// The parts of the tiny ONNX models that stand in for the real ones in the end-to-end
// test, as the fields of their protocol buffers.

/** What makes a model: its messages, its inputs and outputs, its tensors and its nodes. */
export function onnxParts(protoField) {
  const message = (...fields) => Buffer.concat(fields);
  const valueInfo = (name, dims, type = 1) =>
    message(
      protoField(1, name),
      protoField(
        2,
        protoField(
          1,
          message(
            protoField(1, type),
            protoField(
              2,
              message(
                ...dims.map((dim) =>
                  protoField(
                    1,
                    typeof dim === "number"
                      ? protoField(1, dim)
                      : protoField(2, dim),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  /** A tensor of floats or of 64-bit integers, with its dimensions. */
  const tensor = (name, dims, values, integers = false) => {
    const raw = Buffer.alloc(values.length * (integers ? 8 : 4));
    values.forEach((value, at) => {
      if (integers) {
        raw.writeBigInt64LE(BigInt(value), at * 8);
      } else {
        raw.writeFloatLE(value, at * 4);
      }
    });
    return message(
      ...dims.map((dim) => protoField(1, dim)),
      protoField(2, integers ? 7 : 1),
      protoField(8, name),
      protoField(9, raw),
    );
  };
  const node = (type, inputs, output, attributes = []) =>
    message(
      ...inputs.map((input) => protoField(1, input)),
      protoField(2, output),
      protoField(3, output),
      protoField(4, type),
      ...attributes.map(([name, value]) =>
        protoField(
          5,
          Array.isArray(value)
            ? message(
                protoField(1, name),
                ...value.map((each) => protoField(8, each)),
                protoField(20, 7),
              )
            : message(
                protoField(1, name),
                protoField(3, value),
                protoField(20, 2),
              ),
        ),
      ),
    );
  const model = (graph) =>
    message(
      protoField(1, 8),
      protoField(2, "promptline-e2e"),
      protoField(7, graph),
      protoField(8, message(protoField(1, ""), protoField(2, 13))),
    );
  return { message, valueInfo, tensor, node, model };
}
