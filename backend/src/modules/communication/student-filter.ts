import { z } from "zod";
import { prisma } from "../../shared/prisma";
import { normalizeAngolanPhone } from "../exhibitor-messages/application/message-cost";

/**
 * Filtro cruzado de estudantes: dentro de cada campo basta um valor, entre campos têm de bater todos.
 * Um campo vazio não filtra. "" escolhe quem não tem esse dado registado.
 */
export const studentFilterSchema = z.object({
  institutions: z.array(z.string().trim().max(40)).max(20).default([]),
  courses: z.array(z.string().trim().max(200)).max(200).default([]),
  years: z.array(z.string().trim().max(20)).max(20).default([]),
  classCodes: z.array(z.string().trim().max(80)).max(400).default([]),
});
export type StudentFilter = z.infer<typeof studentFilterSchema>;

export type FilterableStudent = {
  institutionCode?: string | null;
  course?: string | null;
  curricularYear?: string | null;
  classCode?: string | null;
};

const cellOf = (student: FilterableStudent) => ({
  institution: student.institutionCode?.trim() ?? "",
  course: student.course?.trim() ?? "",
  year: student.curricularYear?.trim() ?? "",
  classCode: student.classCode?.trim() ?? "",
});

export function matchesStudentFilter(student: FilterableStudent, filter: StudentFilter) {
  const cell = cellOf(student);
  const within = <T>(chosen: T[], value: T) => chosen.length === 0 || chosen.includes(value);
  return within(filter.institutions, cell.institution)
    && within(filter.courses, cell.course)
    && within(filter.years, cell.year)
    && within(filter.classCodes, cell.classCode);
}

export type FilterCell = ReturnType<typeof cellOf> & { registered: number; reachable: number };

/** Totais por universidade, curso, ano e turma, para o filtro contar no ecrã. Sem nomes nem contactos. */
export function buildFilterCells(students: FilterableStudent[], reachable: FilterableStudent[]) {
  const cells = new Map<string, FilterCell>();
  const add = (student: FilterableStudent, field: "registered" | "reachable") => {
    const cell = cellOf(student);
    const key = JSON.stringify(cell);
    const current = cells.get(key) ?? { ...cell, registered: 0, reachable: 0 };
    current[field] += 1;
    cells.set(key, current);
  };
  students.forEach((student) => add(student, "registered"));
  reachable.forEach((student) => add(student, "reachable"));
  return [...cells.values()];
}

/** Estudantes do filtro no formato das campanhas da organização. */
export async function loadFilteredStudentCandidates(filter?: StudentFilter) {
  if (!filter) return [];
  const students = await prisma.student.findMany({
    where: { deletedAt: null },
    select: {
      id: true, studentNumber: true, name: true, course: true, classCode: true, phone: true,
      institutionCode: true, curricularYear: true,
    },
    orderBy: { id: "asc" },
  });
  return students.filter((student) => matchesStudentFilter(student, filter)).map((student) => ({
    studentId: student.id,
    studentNumber: student.studentNumber,
    name: student.name,
    course: student.course,
    classCode: student.classCode,
    phone: student.phone,
    source: "student-filter",
  }));
}

/** Quem tem telemóvel válido. Um telefone conta uma vez. */
export async function loadReachableStudents() {
  const students = await prisma.student.findMany({
    where: { deletedAt: null, phone: { not: null } },
    select: {
      id: true, studentNumber: true, name: true, course: true, classCode: true, phone: true,
      institutionCode: true, curricularYear: true,
    },
    orderBy: { id: "asc" },
  });
  const seen = new Set<string>();
  return students.flatMap((student) => {
    const phone = normalizeAngolanPhone(student.phone);
    if (!phone || seen.has(phone)) return [];
    seen.add(phone);
    return [{ ...student, phone }];
  });
}

export async function loadFilterCells() {
  const [students, reachable] = await Promise.all([
    prisma.student.findMany({
      where: { deletedAt: null },
      select: { course: true, classCode: true, institutionCode: true, curricularYear: true },
    }),
    loadReachableStudents(),
  ]);
  return { cells: buildFilterCells(students, reachable) };
}

export const studentSearchSchema = z.object({
  filter: studentFilterSchema.optional(),
  search: z.string().trim().max(120).default(""),
  studentNumbers: z.array(z.string().trim().max(40)).max(500).optional(),
  page: z.number().int().min(1).default(1),
  limit: z.number().int().min(1).max(500).default(20),
});

const plain = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Procura da administração: cruza o filtro com nome, número, telefone ou e-mail, sem olhar a acentos. */
export async function searchStudents(input: z.infer<typeof studentSearchSchema>) {
  const students = await prisma.student.findMany({
    where: { deletedAt: null, ...(input.studentNumbers ? { studentNumber: { in: input.studentNumbers } } : {}) },
    select: {
      id: true, studentNumber: true, name: true, email: true, phone: true, course: true, classCode: true,
      curricularYear: true, academicPeriod: true, academicYear: true, institutionCode: true, createdAt: true,
    },
  });
  const words = plain(input.search).split(/\s+/).filter(Boolean);
  const filter = input.filter;
  const found = students.filter((student) => {
    if (filter && !matchesStudentFilter(student, filter)) return false;
    if (!words.length) return true;
    const text = plain([student.name, student.studentNumber, student.phone, student.email, student.classCode].filter(Boolean).join(" "));
    return words.every((word) => text.includes(word));
  }).sort((a, b) => (a.name ?? "\uffff").localeCompare(b.name ?? "\uffff", "pt"));
  const start = (input.page - 1) * input.limit;
  return { total: found.length, page: input.page, items: found.slice(start, start + input.limit) };
}
