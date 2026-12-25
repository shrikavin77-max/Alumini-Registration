import { department, departments } from "../lib/config";
const years = Array.from({ length: 29 }, (_, i) => 2026 - i);
export const brand = (
  <header>
    <img
      src="/skcet.png?v=2026"
      width="499"
      height="119"
      alt="Sri Krishna College of Engineering and Technology"
    />
  </header>
);
export function DepartmentOptions() {
  return (
    <>
      {departments.map((x) => (
        <option key={x} value={x}>
          {department(x)}
        </option>
      ))}
    </>
  );
}
export function YearOptions() {
  return (
    <>
      {years.map((x) => (
        <option key={x}>{x}</option>
      ))}
    </>
  );
}
