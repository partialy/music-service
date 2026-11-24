type Challenge = { status: number; body: { status: number; msg: string } };
module.exports = async (): Promise<Challenge> => ({
  status: 501,
  body: { status: 0, msg: 'Complete device verification using the official client' },
});
export {};
