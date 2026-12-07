// Starting lists every installation needs, shared by the demo seed and first-time setup.
export const LEAVE_TYPES = [
  // One paid day of each a month; unused days carry over.
  { name: "Casual Leave", code: "CL", defaultDaysPerYear: 12, monthlyDays: 1, isPaid: true },
  { name: "Sick Leave", code: "SL", defaultDaysPerYear: 12, monthlyDays: 1, isPaid: true },
];

export const DEPARTMENTS = [
  "Client Servicing",
  "Creative & Design",
  "Content",
  "Performance Marketing",
  "Social Media",
  "HR & Admin",
];
