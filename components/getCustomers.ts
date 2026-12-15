// extractAllCustomers.ts

export type ExpenseType = "Mileage" | "General" | "Outstation";

/** Minimal shape each expense must satisfy to be processed. */
export interface CustomerBearingExpense {
  id: string;
  customers: Customer[];
  created_at: any;
  user_id: string;
  user_name?: string;
  username?: string;
}

/** Row shape produced for each valid customer. Matches your original fields. */
export type CustomerRow = Customer & {
  created_at: string;
  expense_type: ExpenseType;
  user_id: string;
  username: string | undefined;
  id: string;
};

export function extractAllCustomers(params: {
  allMileage: CustomerBearingExpense[];
  allGeneral: CustomerBearingExpense[];
  allOutstation: CustomerBearingExpense[];
}): CustomerRow[] {
  const { allMileage, allGeneral, allOutstation } = params;

  const allCustomers: CustomerRow[] = [];

  // Helper to format date consistently
  const formatDate = (date: any): string => {
    if (!date) return "";

    let dateObj: Date;

    if (date.toDate) {
      dateObj = date.toDate();
    } else if (date instanceof Date) {
      dateObj = date;
    } else if (typeof date === "string") {
      dateObj = new Date(date);
    } else {
      return String(date);
    }

    if (isNaN(dateObj.getTime())) {
      return String(date);
    }

    const day = String(dateObj.getDate()).padStart(2, "0");
    const month = String(dateObj.getMonth() + 1).padStart(2, "0");
    const year = dateObj.getFullYear();
    const hours = String(dateObj.getHours()).padStart(2, "0");
    const minutes = String(dateObj.getMinutes()).padStart(2, "0");
    const seconds = String(dateObj.getSeconds()).padStart(2, "0");

    return `${day}-${month}-${year} ${hours}:${minutes}:${seconds}`;
  };

  // Helper to check if customer has any valid values
  const hasValidValues = (customer: Customer): boolean => {
    return Object.values(customer).some((value) => {
      if (typeof value === "string") {
        return value.trim() !== "";
      }
      return value !== null && value !== undefined;
    });
  };

  const collect = (
    expenses: CustomerBearingExpense[],
    expenseType: ExpenseType,
  ) => {
    for (const expense of expenses) {
      if (!expense.customers || expense.customers.length === 0) continue;

      for (const customer of expense.customers) {
        if (!hasValidValues(customer)) continue;

        allCustomers.push({
          ...customer,
          created_at: formatDate(expense.created_at),
          expense_type: expenseType,
          user_id: expense.user_id,
          username: expense.user_name || expense.username,
          id: expense.id,
        });
      }
    }
  };

  collect(allMileage, "Mileage");
  collect(allGeneral, "General");
  collect(allOutstation, "Outstation");

  return allCustomers;
}
