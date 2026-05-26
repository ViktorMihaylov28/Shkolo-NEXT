// Centralized constants for the application

export const ROLE_LABEL: Record<string, string> = {
  admin: "Администратор",
  teacher: "Учител",
  parent: "Родител",
  student: "Ученик",
};

export const ROLE_COLOR: Record<string, string> = {
  admin: "bg-destructive text-destructive-foreground",
  teacher: "bg-primary text-primary-foreground",
  parent: "bg-warning text-warning-foreground",
  student: "bg-success text-success-foreground",
};

export const ROLES = ["admin", "teacher", "parent", "student"] as const;

export const GRADE_TYPE_LABEL: Record<string, string> = {
  control: "Контролно",
  exam: "Класна",
  homework: "Домашно",
  oral: "Устно",
  project: "Проект",
};

export const ABSENCE_TYPE_LABEL: Record<string, string> = {
  excused: "Извинено",
  unexcused: "Неизвинено",
  late: "Закъснение",
};

export const ABSENCE_BADGE: Record<string, string> = {
  excused: "bg-success text-success-foreground",
  unexcused: "bg-destructive text-destructive-foreground",
  late: "bg-warning text-warning-foreground",
};

export const REMARK_TYPE_LABEL: Record<string, string> = {
  praise: "Похвала",
  warning: "Забележка",
};

export const REMARK_BADGE: Record<string, string> = {
  praise: "bg-success text-success-foreground",
  warning: "bg-warning text-warning-foreground",
};

export const DAYS_BG = ["Понеделник", "Вторник", "Сряда", "Четвъртък", "Петък", "Събота", "Неделя"];

export const USER_TITLE_LABEL: Record<string, string> = {
  director: "Директор",
  deputy_director: "Заместник-директор",
};
