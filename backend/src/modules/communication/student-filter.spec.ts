import { describe, expect, it } from "vitest";
import { buildFilterCells, matchesStudentFilter, studentFilterSchema } from "./student-filter";

const ana = { institutionCode: "UOR", course: "Direito", curricularYear: "2", classCode: "TDM" };
const rui = { institutionCode: "UOR", course: "Direito", curricularYear: null, classCode: null };
const filter = (value: object) => studentFilterSchema.parse(value);

describe("filtro cruzado de estudantes", () => {
  it("sem filtro escolhe toda a gente", () => {
    expect([ana, rui].every((person) => matchesStudentFilter(person, filter({})))).toBe(true);
  });
  it("cruza curso, ano e turma", () => {
    expect(matchesStudentFilter(ana, filter({ courses: ["Direito"], years: ["2"], classCodes: ["TDM", "TDN"] }))).toBe(true);
    expect(matchesStudentFilter(ana, filter({ courses: ["Direito"], years: ["3"] }))).toBe(false);
    expect(matchesStudentFilter(ana, filter({ institutions: ["ISPTEC"], courses: ["Direito"] }))).toBe(false);
  });
  it("encontra quem não tem ano nem turma", () => {
    expect(matchesStudentFilter(rui, filter({ years: [""], classCodes: [""] }))).toBe(true);
    expect(matchesStudentFilter(ana, filter({ years: [""] }))).toBe(false);
  });
  it("soma inscritos e contactáveis por grupo", () => {
    expect(buildFilterCells([ana, ana, rui], [ana])).toEqual([
      { institution: "UOR", course: "Direito", year: "2", classCode: "TDM", registered: 2, reachable: 1 },
      { institution: "UOR", course: "Direito", year: "", classCode: "", registered: 1, reachable: 0 },
    ]);
  });
});
