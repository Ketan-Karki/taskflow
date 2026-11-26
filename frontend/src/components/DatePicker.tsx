import { parseDate, type CalendarDate } from "@internationalized/date";
import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";
import {
  Button,
  Calendar,
  CalendarCell,
  CalendarGrid,
  DateInput,
  DatePicker as AriaDatePicker,
  DateSegment,
  Dialog,
  Group,
  Heading,
  Popover,
} from "react-aria-components";

interface DatePickerProps {
  /** ISO date (YYYY-MM-DD) or "" for no date. */
  value: string;
  onChange: (value: string) => void;
  invalid?: boolean;
  id?: string;
  onBlur?: () => void;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  "aria-describedby"?: string;
}

function toDate(value: string): CalendarDate | null {
  if (!value) return null;
  try {
    return parseDate(value);
  } catch {
    return null;
  }
}

/** Custom date picker (React Aria): typed segments plus a calendar popover, no native input. */
export function DatePicker({ value, onChange, invalid, id, onBlur, ...aria }: DatePickerProps) {
  return (
    <AriaDatePicker
      id={id}
      value={toDate(value)}
      onChange={(date) => onChange(date ? date.toString() : "")}
      isInvalid={invalid}
      onBlur={onBlur}
      className="ui-datepicker"
      granularity="day"
      {...aria}
    >
      <Group className="ui-date-group">
        <DateInput className="ui-date-input">
          {(segment) => <DateSegment segment={segment} className="ui-date-segment" />}
        </DateInput>
        {value && (
          <Button className="ui-icon-button" aria-label="Clear date" onPress={() => onChange("")}>
            <X size={14} />
          </Button>
        )}
        <Button className="ui-icon-button" aria-label="Open calendar">
          <CalendarDays size={16} />
        </Button>
      </Group>
      <Popover className="ui-popover" offset={6} placement="bottom end">
        <Dialog className="ui-calendar-dialog">
          <Calendar className="ui-calendar">
            <header className="ui-calendar-header">
              <Button slot="previous" className="ui-icon-button" aria-label="Previous month">
                <ChevronLeft size={16} />
              </Button>
              <Heading className="ui-calendar-heading" />
              <Button slot="next" className="ui-icon-button" aria-label="Next month">
                <ChevronRight size={16} />
              </Button>
            </header>
            <CalendarGrid className="ui-calendar-grid">
              {(date) => <CalendarCell date={date} className="ui-calendar-cell" />}
            </CalendarGrid>
          </Calendar>
        </Dialog>
      </Popover>
    </AriaDatePicker>
  );
}
