import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  nameList,
  namesInLine,
  orderText,
  withoutNames,
} from "../src/shared/document/name-list.ts";
import { orderRows } from "../src/shared/document/order.ts";
import { MAX_SERIES } from "../src/shared/document/series.ts";

/** The names of a list with how many of each, in one line. */
const names = (text: string, fields: string[] = [], each?: number) =>
  nameList(text, fields, each)
    .names.map((name) => `${name.text}×${name.count}`)
    .join(" ");

describe("a line of names", () => {
  it("is split at its commas and at the last “und”", () => {
    assert.deepEqual(namesInLine("Anna, Ben und Clara"), [
      "Anna",
      "Ben",
      "Clara",
    ]);
    assert.deepEqual(namesInLine("Anna, Ben, and Clara"), [
      "Anna",
      "Ben",
      "Clara",
    ]);
    assert.deepEqual(namesInLine("Anna; Ben;  Clara Winter ;"), [
      "Anna",
      "Ben",
      "Clara Winter",
    ]);
  });

  it("keeps couples as one name each", () => {
    assert.deepEqual(namesInLine("Anna und Ben"), ["Anna und Ben"]);
    assert.deepEqual(namesInLine("Anna & Ben, Clara & Emil"), [
      "Anna & Ben",
      "Clara & Emil",
    ]);
    assert.deepEqual(namesInLine(" "), []);
  });
});

describe("a list of names", () => {
  it("takes one name per line, and draws one that comes twice once", () => {
    const list = nameList("Anna\r\n  Ben \n\nClara  Winter\nAnna");
    assert.deepEqual(list.names, [
      { text: "Anna", count: 2 },
      { text: "Ben", count: 1 },
      { text: "Clara Winter", count: 1 },
    ]);
    assert.deepEqual(list.rows[2], { Name: "Clara Winter" });
    assert.equal(list.rows.length, 4);
    assert.deepEqual(list.skipped, []);
    assert.equal(list.tooMany, false);
  });

  it("is empty without a line", () => {
    assert.deepEqual(nameList(" \n "), {
      rows: [],
      names: [],
      skipped: [],
      tooMany: false,
    });
  });

  it("takes several names of one line", () => {
    assert.equal(names("Anna, Ben und Clara"), "Anna×1 Ben×1 Clara×1");
    assert.equal(names("Anna, Ben", [], 3), "Anna×3 Ben×3");
  });

  it("reads how many of a name beside it", () => {
    assert.equal(names("2x Anna\nBen x3\nClara"), "Anna×2 Ben×3 Clara×1");
    assert.equal(names("Anna, 2"), "Anna×2");
    assert.equal(names("Anna,2\nBen,3"), "Anna×2 Ben×3");
    assert.equal(names("Anna;2\nBen\t4"), "Anna×2 Ben×4");
    assert.equal(names("Anna\t2"), "Anna×2");
  });

  it("reads several names with how many of each in one line", () => {
    assert.equal(names("Anna;2;Ben;3"), "Anna×2 Ben×3");
    assert.equal(names("Anna, 2, Ben, 3"), "Anna×2 Ben×3");
    assert.equal(names("Anna\t2\tBen\t3"), "Anna×2 Ben×3");
    assert.equal(names("Anna, x2, Ben, Clara, 3x,"), "Anna×2 Ben×1 Clara×3");
    // Also of a design with a text, whose row has one more cell.
    assert.equal(names("Anna;2;Ben;3", ["Datum"]), "Anna×2 Ben×3");
    assert.deepEqual(nameList("Anna;7;2", ["Alter"]).rows, [
      { Name: "Anna", Alter: "7" },
      { Name: "Anna", Alter: "7" },
    ]);
    // Numbers that belong to no name leave the line as it is.
    assert.equal(names("Anna, 2, 3, Ben"), "Anna, 2, 3, Ben×1");
    assert.equal(names("2, Anna, 3, Ben"), "2, Anna, 3, Ben×1");
  });

  it("goes without the commas behind the names of its lines", () => {
    assert.equal(names("Anna,\nBen,\nClara"), "Anna×1 Ben×1 Clara×1");
    assert.equal(names("Anna;\nBen x2;\nClara, 3,"), "Anna×1 Ben×2 Clara×3");
    assert.equal(names("Name\nAnna,\nBen ;"), "Anna×1 Ben×1");
    // One within a cell of a table belongs to the name.
    assert.equal(
      names('Name;Anzahl\n"Sommer, Anna";2\nWinter, Ben;1'),
      "Sommer, Anna×2 Winter, Ben×1",
    );
    assert.equal(names("Name\nSommer, Anna"), "Sommer, Anna×1");
  });

  it("reads how many with an x in a cell of its own", () => {
    assert.equal(names("Name;Menge\nAnna;2\nBen;x3"), "Anna×2 Ben×3");
    assert.equal(names("Ben;x3\nAnna, x2\nClara;4x"), "Ben×3 Anna×2 Clara×4");
    assert.deepEqual(nameList("Anna;x2", ["Datum"]).rows, [
      { Name: "Anna" },
      { Name: "Anna" },
    ]);
  });

  it("takes a name as one, however its accents are written", () => {
    const list = nameList("Zo\u00eb\nZoe\u0308");
    assert.deepEqual(list.names, [{ text: "Zo\u00eb", count: 2 }]);
  });

  it("reads a table by its headings, as orders do", () => {
    assert.equal(names("Name;Anzahl\nAnna;2\nBen;0"), "Anna×2");
    assert.equal(
      names("Kunde,Vorname,Menge\nK1,Anna,2\nK2,Ben,"),
      "Anna×2 Ben×1",
    );
    // The column that is no quantity is the one of the names.
    assert.equal(names("Artikel,Anzahl\nAnna,2"), "Anna×2");
    assert.equal(names('Name\tQuantity\n"Anna\tM"\t2'), "Anna M×2");
    assert.equal(names("Name\nAnna\nBen"), "Anna×1 Ben×1");
  });

  it("fills the texts of the design by the same rows", () => {
    const fields = ["Name", "Datum"];
    assert.deepEqual(nameList("name\tdatum\nAnna\t24.12.", fields).rows, [
      { Name: "Anna", Datum: "24.12." },
    ]);
    assert.deepEqual(nameList("Anna;24.12.;2\nBen;25.12.", fields).rows, [
      { Name: "Anna", Datum: "24.12." },
      { Name: "Anna", Datum: "24.12." },
      { Name: "Ben", Datum: "25.12." },
    ]);
    // A number behind the name alone says how many, not the date.
    assert.deepEqual(nameList("Anna;2", fields).rows, [
      { Name: "Anna" },
      { Name: "Anna" },
    ]);
    assert.deepEqual(nameList("Anna\nBen", ["Datum"]).rows, [
      { Name: "Anna" },
      { Name: "Ben" },
    ]);
  });

  it("leaves out rows without a name or with one that is too long", () => {
    const list = nameList(`Name;Anzahl\n;3\n${"x".repeat(61)};1\nAnna;1`);
    assert.deepEqual(list.skipped, [
      { row: 1, why: "empty" },
      { row: 2, why: "long" },
    ]);
    assert.equal(list.rows.length, 1);
    // Separators alone are no name.
    assert.deepEqual(nameList("Anna\n;;").skipped, [{ row: 2, why: "empty" }]);
    assert.deepEqual(nameList(";;").names, []);
    // A table whose columns are all others has no names.
    assert.deepEqual(nameList("Datum;Anzahl\n24.12.;2", ["Datum"]).names, []);
  });

  it("says that it asks for more pieces than a series makes", () => {
    const list = nameList(`Anna;${MAX_SERIES}\nBen;1`);
    assert.equal(list.tooMany, true);
    assert.equal(list.rows.length, MAX_SERIES);
    assert.deepEqual(list.names, [{ text: "Anna", count: MAX_SERIES }]);
    // No name with a number in it, which would be drawn as it is.
    assert.deepEqual(nameList("1000x Anna\nBen x1000").names, []);
    assert.equal(nameList("1000x Anna\nBen x1000").tooMany, true);
  });

  it("goes without the names that the user leaves out", () => {
    const list = withoutNames(nameList("Anna\nBen\nAnna"), ["Anna"]);
    assert.deepEqual(list.rows, [{ Name: "Ben" }]);
    assert.deepEqual(list.names, [{ text: "Ben", count: 1 }]);
  });
});

describe("the table of a list for an order", () => {
  it("counts the same rows and is read again as they were", () => {
    const { rows } = nameList(
      'Name;Datum;Anzahl\nAnna;24.12.;2\n"Ben ""B""";;1\nAnna;24.12.;1',
      ["Datum"],
    );
    const text = orderText(rows, "Anzahl");
    assert.equal(
      text,
      'Name\tDatum\tAnzahl\nAnna\t24.12.\t3\n"Ben ""B"""\t\t1',
    );
    assert.equal(orderRows(text, ["Name"]).length, 4);
    assert.equal(orderRows(text, ["Name"])[3]?.Name, 'Ben "B"');
    assert.equal(
      orderText([{ Name: "Anna" }, { Datum: "1" }], "Quantity"),
      "Name\tDatum\tQuantity\nAnna\t\t1\n\t1\t1",
    );
  });
});
