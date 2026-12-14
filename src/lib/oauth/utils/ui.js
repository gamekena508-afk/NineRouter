import ora from "ora";

/**
 * UI Helper Functions
 */

const colorize = (code, message) => `\u001b[${code}m${message}\u001b[0m`;
const colors = {
  green: (message) => colorize(32, message),
  red: (message) => colorize(31, message),
  blue: (message) => colorize(34, message),
  yellow: (message) => colorize(33, message),
  gray: (message) => colorize(90, message),
};

export function success(message) {
  console.log(colors.green(`\n✓ ${message}\n`));
}

export function error(message) {
  console.log(colors.red(`\n✗ ${message}\n`));
}

export function info(message) {
  console.log(colors.blue(`\n${message}\n`));
}

export function warn(message) {
  console.log(colors.yellow(`\n⚠ ${message}\n`));
}

export function gray(message) {
  console.log(colors.gray(message));
}

export function spinner(text) {
  return ora(text);
}

export function printSection(title) {
  console.log(colors.blue(`\n${title}\n`));
}

export function printKeyValue(key, value, isSuccess = false) {
  const color = isSuccess ? colors.green : colors.gray;
  console.log(color(`  ${key}: ${value}`));
}

export function printList(items, isSuccess = false) {
  const symbol = isSuccess ? "✓" : "✗";
  const color = isSuccess ? colors.green : colors.gray;
  items.forEach((item) => {
    console.log(color(`  ${symbol} ${item}`));
  });
}

