export const DEFAULT_SETTINGS = {
  totalMembers: 40,
  groups: 2,
  totalMonths: 20,
  currentMonth: 1,
  groupAmount: 400000,
  interestRate: 1.5,
  monthlyPayment: 20000,
  commission: 2000,
};

export const formatCurrency = (amount) => {
  const value = Number(amount);
  if (
    amount === null ||
    amount === undefined ||
    amount === "" ||
    !Number.isFinite(value)
  )
    return "—";
  return `₹${value.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
};

export function membersPerGroup(settings) {
  return settings.totalMembers / settings.groups;
}

export function validateSettings(settings) {
  const errors = [];
  const integerFields = [
    ["totalMembers", "Total members", 2],
    ["groups", "Number of groups", 1],
    ["totalMonths", "Total months", 1],
    ["currentMonth", "Current month", 1],
  ];

  integerFields.forEach(([key, label, min]) => {
    if (
      !Number.isInteger(Number(settings[key])) ||
      Number(settings[key]) < min
    ) {
      errors.push(`${label} must be a whole number of at least ${min}.`);
    }
  });
  if (errors.length) return errors;

  if (settings.groups > settings.totalMembers) {
    errors.push("Number of groups cannot exceed total members.");
  } else if (settings.totalMembers % settings.groups !== 0) {
    errors.push("Total members must divide equally across the groups.");
  }
  if (settings.currentMonth > settings.totalMonths) {
    errors.push("Current month cannot exceed total months.");
  }
  if (settings.totalMonths > membersPerGroup(settings)) {
    errors.push(
      "Total months cannot exceed members per group for the starting-price formula.",
    );
  }
  if (
    Number.isFinite(Number(settings.groupAmount)) &&
    Number(settings.groupAmount) > 0 &&
    Number.isFinite(Number(settings.interestRate)) &&
    Number(settings.interestRate) >= 0 &&
    Number.isFinite(Number(settings.groups)) &&
    Number(settings.groups) > 0 &&
    Number.isFinite(Number(settings.totalMembers)) &&
    Number(settings.totalMembers) > 0 &&
    calculateStartingPrice(settings, 1) >= Number(settings.groupAmount)
  ) {
    errors.push(
      "Month 1 starting price must be below the chit amount per group so bids can be placed.",
    );
  }

  [
    ["groupAmount", "Chit amount per group"],
    ["interestRate", "Interest rate"],
    ["monthlyPayment", "Monthly payment per person"],
    ["commission", "Commission"],
  ].forEach(([key, label]) => {
    const value = Number(settings[key]);
    if (
      !Number.isFinite(value) ||
      value < 0 ||
      (key === "groupAmount" && value === 0)
    ) {
      errors.push(
        `${label} must be ${key === "groupAmount" ? "greater than zero" : "zero or greater"}.`,
      );
    }
  });
  return errors;
}

export function calculateStartingPrice(
  settings,
  month = settings.currentMonth,
) {
  const perMemberInterest =
    settings.groupAmount * (settings.interestRate / 100);
  return (membersPerGroup(settings) - (Number(month) - 1)) * perMemberInterest;
}

export function validateBids({
  startingPrice,
  groupBids,
  group1Bid,
  group2Bid,
  groupAmount,
}) {
  const errors = [];
  const bids = groupBids || [group1Bid, group2Bid];
  bids.forEach((value, index) => {
    const label = `Group ${index + 1}`;
    const bid = Number(value);
    if (
      value === null ||
      value === undefined ||
      value === "" ||
      !Number.isFinite(bid) ||
      bid < 0
    )
      errors.push(`${label} bid cannot be negative or empty.`);
    else if (bid < startingPrice)
      errors.push(`${label} bid cannot be below the starting price.`);
    else if (bid >= groupAmount)
      errors.push(`${label} bid must be less than the group chit amount.`);
  });
  return errors;
}

export function deriveRecord(record, fallbackSettings = DEFAULT_SETTINGS) {
  const snapshot = { ...fallbackSettings, ...(record.settingsSnapshot || {}) };
  const groupBids = record.groupBids || [record.group1Bid, record.group2Bid];
  const bidTotal = groupBids.reduce((sum, bid) => sum + Number(bid), 0);
  const totalKasuru = bidTotal - Number(record.commission);
  const kasuruPerPerson = totalKasuru / snapshot.totalMembers;
  const actualGivenPerPerson = Number(record.actualGivenPerPerson ?? 0);
  const totalDistributed = actualGivenPerPerson * snapshot.totalMembers;
  const groupPayouts = groupBids.map(
    (bid) => snapshot.groupAmount - Number(bid),
  );

  return {
    totalKasuru,
    kasuruPerPerson,
    actualGivenPerPerson,
    totalDistributed,
    remainingKasuruPerPerson: kasuruPerPerson - actualGivenPerPerson,
    remainingKasuru: totalKasuru - totalDistributed,
    monthlyPaymentPerPerson: snapshot.monthlyPayment - actualGivenPerPerson,
    totalActualPayments:
      (snapshot.monthlyPayment - actualGivenPerPerson) * snapshot.totalMembers,
    groupPayouts,
    totalPayout: groupPayouts.reduce((sum, payout) => sum + payout, 0),
    groupBids,
    bidTotal,
    members: snapshot.totalMembers,
    groupAmount: snapshot.groupAmount,
  };
}

export function calculateIndividualProfit(
  history,
  payout,
  settings = DEFAULT_SETTINGS,
) {
  const totalPaid = history.reduce(
    (total, record) =>
      total + deriveRecord(record, settings).monthlyPaymentPerPerson,
    0,
  );
  const payoutValue = Number(payout);
  if (
    payout === "" ||
    payout === null ||
    payout === undefined ||
    !Number.isFinite(payoutValue) ||
    payoutValue < 0
  ) {
    return { totalPaid, payout: null, profit: null };
  }
  return { totalPaid, payout: payoutValue, profit: payoutValue - totalPaid };
}

export function validateRecord(record, settings = DEFAULT_SETTINGS) {
  const errors = [];
  const month = Number(record.month);
  if (!Number.isInteger(month) || month < 1 || month > settings.totalMonths) {
    errors.push(
      `Month must be a whole number between 1 and ${settings.totalMonths}.`,
    );
  }
  const startingPrice = Number(record.startingPrice);
  if (!Number.isFinite(startingPrice) || startingPrice < 0) {
    errors.push("Starting price must be zero or greater.");
  }
  errors.push(
    ...validateBids({
      startingPrice,
      groupBids: record.groupBids,
      group1Bid: record.group1Bid,
      group2Bid: record.group2Bid,
      groupAmount: settings.groupAmount,
    }),
  );
  if (record.groupBids && record.groupBids.length !== settings.groups) {
    errors.push(`This record needs exactly ${settings.groups} group bids.`);
  }
  const commission = Number(record.commission);
  const actualGiven = Number(record.actualGivenPerPerson);
  if (!Number.isFinite(commission) || commission < 0)
    errors.push("Commission must be zero or greater.");
  if (!Number.isFinite(actualGiven) || actualGiven < 0) {
    errors.push("Actual amount given per person must be zero or greater.");
  }
  const stats = deriveRecord(record, settings);
  if (commission > stats.bidTotal)
    errors.push("Commission cannot exceed combined bids.");
  if (actualGiven > settings.monthlyPayment)
    errors.push("Actual distribution cannot exceed monthly payment.");
  return errors;
}

export function calculateKasuruBalance(
  history,
  settings = DEFAULT_SETTINGS
) {
  return history.reduce(
    (total, record) =>
      total + deriveRecord(record, settings).remainingKasuru,
    0
  );
}

export function nextUnrecordedMonth(history, totalMonths) {
  const saved = new Set(history.map((record) => Number(record.month)));
  for (let month = 1; month <= totalMonths; month += 1) {
    if (!saved.has(month)) return month;
  }
  return totalMonths;
}
