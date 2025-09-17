
import { eachDayOfInterval, format, getDay, isSameDay, startOfWeek } from 'date-fns';

export function getDaysInMonth(year: number, month: number) {
  const startDate = startOfWeek(new Date(year, month, 1));
  const endDate = new Date(year, month + 1, 0);
  const lastDate = startOfWeek(endDate, { weekStartsOn: getDay(endDate) });
  const lastDayOfMonth = new Date(lastDate.setDate(lastDate.getDate() + 6));
  return eachDayOfInterval({ start: startDate, end: lastDayOfMonth });
}
