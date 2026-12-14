export type AccountType = 'bank' | 'cash' | 'ewallet' | 'credit_card' | 'investment';
export type CategoryType = 'income' | 'expense';
export type TransactionType = 'income' | 'expense' | 'transfer';

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  logoKey: string | null;
  currency: string;
  openingBalanceMinor: string | number;
  isArchived: boolean;
  balanceMinor: string | number;
}

export interface Category {
  id: string;
  name: string;
  type: CategoryType;
  icon: string | null;
  color: string | null;
  parentId: string | null;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  accountId: string;
  toAccountId: string | null;
  categoryId: string | null;
  amountMinor: string | number;
  occurredOn: string;
  note: string | null;
  tags: string[];
  category: Pick<Category, 'id' | 'name' | 'color' | 'type'> | null;
  account: Pick<Account, 'id' | 'name'>;
  toAccount: Pick<Account, 'id' | 'name'> | null;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

export interface Attachment {
  id: string;
  transactionId: string | null;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

export interface Summary {
  incomeMinor: string | number;
  expenseMinor: string | number;
  netMinor: string | number;
  from: string | null;
  to: string | null;
}

export interface CategoryTotal {
  categoryId: string | null;
  categoryName: string;
  color: string | null;
  totalMinor: string | number;
}

export interface CashflowPoint {
  month: string;
  incomeMinor: string | number;
  expenseMinor: string | number;
}

export interface CreateAccountPayload {
  name: string;
  type: AccountType;
  logoKey?: string;
  currency?: string;
  openingBalanceMinor?: number;
}

export interface CreateTransactionPayload {
  type: TransactionType;
  accountId: string;
  toAccountId?: string;
  categoryId?: string;
  amountMinor: number;
  occurredOn: string;
  note?: string;
  tags?: string[];
}

export interface TransactionQuery {
  page?: number;
  limit?: number;
  from?: string;
  to?: string;
  categoryId?: string;
  accountId?: string;
  type?: TransactionType;
  q?: string;
}

export interface ReportQuery {
  from?: string;
  to?: string;
  accountId?: string;
}

export interface Budget {
  id: string;
  categoryId: string;
  categoryName: string;
  categoryColor: string | null;
  month: string;
  limitMinor: string | number;
  spentMinor: string | number;
  remainingMinor: string | number;
  overLimit: boolean;
  percentUsed: number;
}

export type Frequency = 'daily' | 'weekly' | 'monthly' | 'yearly';

export interface RecurringRule {
  id: string;
  templateType: TransactionType;
  templateAccountId: string;
  templateToAccountId: string | null;
  templateCategoryId: string | null;
  templateAmountMinor: string | number;
  templateNote: string | null;
  frequency: Frequency;
  interval: number;
  startDate: string;
  endDate: string | null;
  nextRunOn: string;
  isActive: boolean;
  account: Pick<Account, 'id' | 'name'>;
  toAccount: Pick<Account, 'id' | 'name'> | null;
  category: Pick<Category, 'id' | 'name' | 'color' | 'type'> | null;
}

export interface CategoryInsight {
  categoryId: string;
  categoryName: string;
  color: string | null;
  currentMinor: string | number;
  averageMinor: string | number;
  changePct?: number;
}

export interface Insights {
  month: string;
  monthOverMonth: {
    incomeMinor: string | number;
    expenseMinor: string | number;
    incomeChangePct: number | null;
    expenseChangePct: number | null;
  };
  topCategory: CategoryInsight | null;
  unusualCategories: CategoryInsight[];
}

export type AssetType = 'stock' | 'mutual_fund';
export type InvestmentTxType = 'buy' | 'sell' | 'dividend' | 'fee';

export interface Holding {
  id: string;
  type: AssetType;
  name: string;
  tickerOrCode: string | null;
  currency: string;
  latestPriceMinor: string | number;
  pricedOn: string | null;
  units: number;
  averageCostMinor: number;
  costBasisMinor: string | number;
  marketValueMinor: string | number;
  gainMinor: string | number;
  gainPct: number | null;
  transactions: number;
}

export interface Portfolio {
  totalCostMinor: string | number;
  totalValueMinor: string | number;
  totalGainMinor: string | number;
  totalGainPct: number | null;
  allocation: { type: AssetType; valueMinor: string | number }[];
  holdings: Holding[];
}

export interface InvestmentTransaction {
  id: string;
  assetId: string;
  type: InvestmentTxType;
  units: string | number;
  pricePerUnit: string | number;
  amountMinor: string | number;
  feeMinor: string | number;
  occurredOn: string;
  asset: { id: string; name: string; type: AssetType };
}

export interface Goal {
  id: string;
  name: string;
  targetMinor: string | number;
  targetDate: string | null;
  linkedAccountId: string | null;
  linkedAccountName: string | null;
  savedMinor: string | number;
  remainingMinor: string | number;
  percentSaved: number;
  achieved: boolean;
  daysLeft: number | null;
  monthlyNeededMinor: string | number | null;
}

export interface ForecastPoint {
  month: string;
  projectedBalanceMinor: string | number;
  projectedIncomeMinor: string | number;
  projectedExpenseMinor: string | number;
}

export interface Forecast {
  currentBalanceMinor: string | number;
  averageMonthlyIncomeMinor: string | number;
  averageMonthlyExpenseMinor: string | number;
  averageMonthlyNetMinor: string | number;
  historyMonths: number;
  months: ForecastPoint[];
  upcomingRecurring: {
    id: string;
    type: TransactionType;
    label: string;
    amountMinor: string | number;
    nextRunOn: string;
  }[];
}

// ---------- Phase 5: currencies, subscriptions, CSV ----------

export interface CurrencyRate {
  currency: string;
  rate: number;
  asOf: string;
}

export interface ConvertResult {
  amount: number;
  from: string;
  to: string;
  convertedAmount: number;
}

export interface CurrencySync {
  source: string;
  asOf: string;
  updated: number;
  currencies: string[];
}

export interface Subscription {
  id: string;
  name: string;
  amountMinor: string | number;
  currency: string;
  accountId: string | null;
  accountName: string | null;
  categoryId: string | null;
  categoryName: string | null;
  frequency: Frequency;
  interval: number;
  nextPaymentOn: string;
  reminderDays: number;
  isActive: boolean;
  notes: string | null;
  daysUntil: number;
  overdue: boolean;
  dueSoon: boolean;
  monthlyEquivalentMinor: string | number;
}

export interface SubscriptionReminder {
  days: number;
  count: number;
  totalMinor: string | number;
  items: Subscription[];
}

export interface ImportResult {
  imported: number;
  skipped: number;
  errors: { line: number; message: string }[];
}
