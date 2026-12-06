import { z } from 'zod';
import { ACCOUNT_TYPES, POLES, type Data, type Kind } from './types';
import { today } from './format';

export type Field = { adv?: boolean; name: string; label: string; type?: 'text' | 'number' | 'date' | 'select' | 'checkbox'; options?: [string, string][] };
export type FormDef = { fields: Field[]; schema: z.ZodType; defaults: Record<string, unknown> };

const F = (name: string, label: string, type: Field['type'] = 'text', options?: [string, string][]): Field => ({ name, label, type, options });
const A = (f: Field): Field => ({ ...f, adv: true });
const none: [string, string] = ['', '—'];
const opt = z.string().max(500).nullish().transform((v) => v || null);
// FCFA : montants entiers uniquement, sans erreur d'arrondi
const int = z.coerce.number({ error: 'Montant invalide' }).int('Pas de décimales en FCFA').max(1e15);

export function accountForm(editing: boolean): FormDef {
  return {
    fields: [F('name', 'Nom (ex. Wave perso)'), F('type', 'Type', 'select', Object.entries(ACCOUNT_TYPES)), F('pole', 'Pôle', 'select', Object.entries(POLES)),
      F('initial_balance', editing ? 'Solde de départ (avant les opérations)' : 'Montant actuel', 'number'), A(F('archived', 'Archiver ce compte (retiré des totaux)', 'checkbox'))],
    schema: z.object({ name: z.string().trim().min(1, 'Obligatoire').max(60), type: z.string(), pole: z.enum(['personal', 'business']), initial_balance: int, archived: z.boolean() }),
    defaults: { type: 'cash', pole: 'personal', initial_balance: 0, archived: false },
  };
}

export function transactionForm(d: Data, kind: Kind): FormDef {
  const isTransfer = kind === 'transfer';
  const accounts: [string, string][] = d.accounts.filter((a) => !a.archived).map((a) => [a.id, `${a.name} (${POLES[a.pole]})`]);
  const cats = d.categories.filter((c) => c.kind === kind).map((c) => [c.name, c.name] as [string, string]);
  const fields = [
    F('amount', 'Montant', 'number'),
    F('account_id', isTransfer ? 'De (compte source)' : kind === 'income' ? 'Reçu sur le compte' : 'Payé avec le compte', 'select', [none, ...accounts]),
    ...(isTransfer ? [F('to_account_id', 'Vers (compte destination)', 'select', [none, ...accounts])] : [F('category', 'Catégorie', 'select', [none, ...cats])]),
    F('note', 'Note'),
    A(F('date', 'Date (aujourd’hui par défaut)', 'date')),
  ];
  const schema = z.object({
    amount: int.positive('Doit être supérieur à 0'), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date obligatoire'),
    account_id: z.string().min(1, 'Choisissez un compte'), to_account_id: opt, category: opt, note: opt,
  }).superRefine((v, ctx) => {
    const bad = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
    if (isTransfer && !v.to_account_id) bad('to_account_id', 'Choisissez la destination');
    if (isTransfer && v.to_account_id === v.account_id) bad('to_account_id', 'Doit être différent du compte source');
    if (v.date > today()) bad('date', 'Date dans le futur : non autorisée');
  });
  return { fields, schema, defaults: { kind, date: today(), account_id: '' } };
}
