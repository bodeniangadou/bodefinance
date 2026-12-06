export type Pole = 'personal' | 'business';
export type Kind = 'income' | 'expense' | 'transfer';
type Base = { id: string; created_at?: string; updated_at?: string };
export type Account = Base & { name: string; type: string; pole: Pole; initial_balance: number; archived: boolean };
export type Transaction = Base & { kind: Kind; amount: number; date: string; account_id: string; to_account_id?: string | null; category?: string | null; note?: string | null; deleted_at?: string | null };
export type Category = Base & { name: string; kind: 'income' | 'expense' };
export type Data = { accounts: Account[]; categories: Category[]; transactions: Transaction[] };
export type TableName = keyof Data;
// ordre compatible avec les clés étrangères
export const TABLES: TableName[] = ['accounts', 'categories', 'transactions'];
export const emptyData = (): Data => ({ accounts: [], categories: [], transactions: [] });

export const ACCOUNT_TYPES: Record<string, string> = { cash: 'Espèces', wave: 'Wave', orange: 'Orange Money', mobile: 'Autre Mobile Money', bank: 'Banque', custom: 'Autre' };
export const POLES: Record<Pole, string> = { personal: 'Personnel', business: 'Business' };
export const KINDS: Record<Kind, string> = { income: 'Revenu', expense: 'Dépense', transfer: 'Transfert' };
export const INCOME_CATEGORIES = ['Ventes / activité', 'Salaire', 'Cadeaux', 'Remboursement reçu', 'Autres revenus'];
export const EXPENSE_CATEGORIES = ['Alimentation', 'Transport', 'Santé', 'Logement', 'Communication', 'Habillement', 'Famille', 'Éducation', 'Loisirs', 'Dons', 'Factures', 'Frais (Mobile Money, banque)', 'Achats pour le business', 'Autres'];
