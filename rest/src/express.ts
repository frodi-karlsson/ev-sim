export function asyncHandler(
  fn: (req: any, res: any, next: any) => Promise<any>,
): (req: any, res: any, next: any) => void {
  return function (req: any, res: any, next: any): void {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
