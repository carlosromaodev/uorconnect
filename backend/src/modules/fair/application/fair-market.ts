import { prisma } from "../../../shared/prisma";

/**
 * Bolsa de projetos, com dinheiro fictício.
 * O preço sobe em linha reta com as partes em circulação: preço = BASE + PASSO * partes.
 * Comprar e vender logo a seguir devolve o mesmo valor, por isso ninguém ganha a negociar sozinho.
 */
const BASE = 100;
const STEP = 0.02;

export const priceOf = (units: number) => BASE + STEP * units;
/** Partes que um valor compra quando já há `units` em circulação. */
export const unitsFor = (amount: number, units: number) => {
  const price = priceOf(units);
  return (Math.sqrt(price * price + 2 * STEP * amount) - price) / STEP;
};
/** Valor que se recebe ao vender `held` partes quando há `units` em circulação. */
export const valueOf = (held: number, units: number) => priceOf(units) * held - (STEP * held * held) / 2;
/** Partes a vender para receber um valor. */
export const unitsToSell = (amount: number, units: number) => {
  const price = priceOf(units);
  return (price - Math.sqrt(Math.max(0, price * price - 2 * STEP * amount))) / STEP;
};

const kz = (value: number) => Math.floor(value + 1e-6);
const round = (value: number, digits = 2) => Number(value.toFixed(digits));

async function stockUnits(ids?: number[]) {
  const rows = await prisma.fairStock.findMany(ids ? { where: { submissionId: { in: ids } } } : undefined);
  return new Map(rows.map((row) => [row.submissionId, row]));
}

export async function getMarket() {
  const [projects, stocks, investors, trades] = await Promise.all([
    prisma.submission.findMany({ where: { status: "APPROVED", deletedAt: null }, select: { id: true } }),
    stockUnits(),
    prisma.fairInvestment.groupBy({ by: ["submissionId"], _count: { studentId: true }, _sum: { cost: true } }),
    prisma.fairTrade.findMany({ orderBy: { id: "desc" }, take: 3000, select: { submissionId: true, price: true, createdAt: true } }),
  ]);
  const people = new Map(investors.map((row) => [row.submissionId, row]));
  return projects.map(({ id }) => {
    const stock = stocks.get(id);
    const price = priceOf(stock?.units ?? 0);
    const history = trades.filter((trade) => trade.submissionId === id).slice(0, 40).reverse();
    return {
      submissionId: id, price: round(price), growth: round((price / BASE - 1) * 100), suspended: stock?.suspended ?? false,
      investors: people.get(id)?._count.studentId ?? 0, invested: people.get(id)?._sum.cost ?? 0,
      history: history.map((trade) => ({ price: round(trade.price), at: trade.createdAt })),
    };
  }).sort((a, b) => b.price - a.price || a.submissionId - b.submissionId);
}

export async function readWallet(studentId: number, defaultInitial: number) {
  const [wallet, holdings, movements] = await Promise.all([
    prisma.fairWallet.findUnique({ where: { studentId } }),
    prisma.fairInvestment.findMany({ where: { studentId } }),
    prisma.fairTrade.findMany({
      where: { studentId }, orderBy: { id: "desc" }, take: 50,
      select: { id: true, submissionId: true, side: true, amount: true, price: true, createdAt: true },
    }),
  ]);
  const stocks = await stockUnits(holdings.map((item) => item.submissionId));
  const positions = holdings.map((item) => ({
    submissionId: item.submissionId, units: round(item.units, 4), cost: item.cost,
    value: kz(valueOf(item.units, stocks.get(item.submissionId)?.units ?? item.units)),
  }));
  const initial = wallet?.initial ?? defaultInitial;
  const cash = wallet?.cash ?? defaultInitial;
  const value = cash + positions.reduce((sum, item) => sum + item.value, 0);
  return { initial, cash, value, growth: initial ? round((value / initial - 1) * 100) : 0, isTeacher: wallet?.isTeacher ?? false, positions, movements };
}

/** Quem mais fez crescer a carteira, em percentagem. Só tem nome quem autorizou o perfil público. */
export async function getMarketRanking(limit = 20) {
  const [wallets, holdings, stocks] = await Promise.all([
    prisma.fairWallet.findMany(), prisma.fairInvestment.findMany(), stockUnits(),
  ]);
  const held = new Map<number, number>();
  for (const item of holdings) {
    held.set(item.studentId, (held.get(item.studentId) ?? 0) + kz(valueOf(item.units, stocks.get(item.submissionId)?.units ?? item.units)));
  }
  const top = wallets
    .filter((wallet) => wallet.initial > 0)
    .map((wallet) => ({ studentId: wallet.studentId, value: wallet.cash + (held.get(wallet.studentId) ?? 0), initial: wallet.initial }))
    .map((item) => ({ ...item, growth: round((item.value / item.initial - 1) * 100) }))
    .sort((a, b) => b.growth - a.growth || a.studentId - b.studentId)
    .slice(0, limit);
  const students = await prisma.student.findMany({
    where: { id: { in: top.map((item) => item.studentId) }, deletedAt: null },
    select: { id: true, name: true, course: true, profileExtra: { select: { consentPublicProfile: true } } },
  });
  return top.map((item, index) => {
    const student = students.find((row) => row.id === item.studentId);
    const visible = student?.profileExtra?.consentPublicProfile === true;
    return { position: index + 1, name: visible ? student.name : null, course: visible ? student.course : null, growth: item.growth, value: item.value };
  });
}

/** Devolve o motivo quando o movimento não pode ser feito. */
export async function tradeStock(input: { studentId: number; submissionId: number; side: "BUY" | "SELL"; amount?: number; initial: number }) {
  const { studentId, submissionId, side } = input;
  await prisma.fairWallet.upsert({ where: { studentId }, update: {}, create: { studentId, initial: input.initial, cash: input.initial } });
  await prisma.fairStock.upsert({ where: { submissionId }, update: {}, create: { submissionId } });
  return prisma.$transaction(async (tx): Promise<string | null> => {
    // Bloqueia sempre a carteira e depois o projeto: dois pedidos ao mesmo tempo esperam um pelo outro.
    const wallet = await tx.fairWallet.update({ where: { studentId }, data: { updatedAt: new Date() } });
    const stock = await tx.fairStock.update({ where: { submissionId }, data: { updatedAt: new Date() } });
    if (stock.suspended) return "Este projeto está suspenso na bolsa.";
    const key = { studentId_submissionId: { studentId, submissionId } };
    const held = await tx.fairInvestment.findUnique({ where: key });
    let amount: number;
    let units: number;
    let total: number;
    if (side === "BUY") {
      amount = input.amount ?? 0;
      if (amount > wallet.cash) return "Não tens saldo que chegue.";
      units = unitsFor(amount, stock.units);
      total = stock.units + units;
      await tx.fairInvestment.upsert({
        where: key, update: { units: { increment: units }, cost: { increment: amount } }, create: { studentId, submissionId, units, cost: amount },
      });
      await tx.fairWallet.update({ where: { studentId }, data: { cash: { decrement: amount } } });
    } else {
      if (!held) return "Não tens nada investido neste projeto.";
      const value = kz(valueOf(held.units, stock.units));
      const all = !input.amount || input.amount >= value;
      amount = all ? value : input.amount!;
      units = all ? held.units : unitsToSell(amount, stock.units);
      total = Math.max(0, stock.units - units);
      if (all) await tx.fairInvestment.delete({ where: key });
      else {
        await tx.fairInvestment.update({
          where: key, data: { units: held.units - units, cost: Math.round(held.cost * (1 - units / held.units)) },
        });
      }
      await tx.fairWallet.update({ where: { studentId }, data: { cash: { increment: amount } } });
    }
    await tx.fairStock.update({ where: { submissionId }, data: { units: total } });
    await tx.fairTrade.create({ data: { studentId, submissionId, side, amount, units, price: priceOf(total) } });
    return null;
  });
}

/** Muda o saldo inicial de uma conta sem mexer no que já está investido. */
export async function setWalletInitial(studentId: number, initial: number, isTeacher: boolean) {
  return prisma.$transaction(async (tx) => {
    const current = await tx.fairWallet.findUnique({ where: { studentId } });
    if (!current) return tx.fairWallet.create({ data: { studentId, initial, cash: initial, isTeacher } });
    const cash = current.cash + initial - current.initial;
    if (cash < 0) return null;
    return tx.fairWallet.update({ where: { studentId }, data: { initial, cash: { increment: initial - current.initial }, isTeacher } });
  });
}
