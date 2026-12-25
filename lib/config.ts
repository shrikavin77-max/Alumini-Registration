export const labels: Record<string, string> = {
  CSE: "Computer Science and Engineering",
  ECE: "Electronics and Communication Engineering",
  EEE: "Electrical and Electronics Engineering",
  IT: "Information Technology",
  Mechanical: "Mechanical Engineering",
  Civil: "Civil Engineering",
  Mechatronics: "Mechatronics Engineering",
  "AI & DS": "Artificial Intelligence and Data Science",
  "CSE (Cyber Security)": "Computer Science and Engineering (Cyber Security)",
  "CSE (IoT)": "Computer Science and Engineering (Internet of Things)",
  CSBS: "Computer Science and Business Systems",
  "CSE (AI & ML)": "Computer Science and Engineering (AI and Machine Learning)",
  "M.Tech CSE": "Master of Technology in Computer Science and Engineering",
  "M.Tech DS": "Master of Technology in Data Science",
  "ME Structural": "Master of Engineering in Structural Engineering",
  "ME CSE": "Master of Engineering in Computer Science and Engineering",
  MBA: "Master of Business Administration",
  MCA: "Master of Computer Applications",
  Other: "Other department",
};
export const departments = Object.keys(labels);
export const department = (code: string) => labels[code] || code;
export const number = (n: number) => String(n).padStart(4, "0");
export type Ticket = {
  n: number;
  name: string;
  dept: string;
  batch: number;
  arrived: string;
};
export type Draw = {
  id: number;
  roster: number[];
  rounds: number[][];
  seed: string | null;
  commitment: string;
  winner: Ticket | null;
};
