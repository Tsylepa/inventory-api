import {
  argon2,
  type Argon2Parameters,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';
import { promisify } from 'node:util';

const argon2Async = promisify(argon2);

const cost = { memory: 19_456, passes: 2, parallelism: 1 };
const saltLength = 16;
const tagLength = 32;

function derive(parameters: Argon2Parameters) {
  return argon2Async('argon2id', parameters);
}

/** Hashes a password into a PHC string, which keeps the cost with the hash. */
export async function hashPassword(password: string) {
  const nonce = randomBytes(saltLength);
  const tag = await derive({ message: password, nonce, tagLength, ...cost });
  const { memory, passes, parallelism } = cost;
  return `$argon2id$v=19$m=${memory},t=${passes},p=${parallelism}$${encode(nonce)}$${encode(tag)}`;
}

export async function verifyPassword(password: string, hash: string) {
  const match =
    /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([^$]+)\$([^$]+)$/.exec(hash);
  if (!match) throw new Error('Unsupported password hash format');

  const [, memory, passes, parallelism, salt, encodedTag] = match;
  const expected = Buffer.from(encodedTag, 'base64');
  const actual = await derive({
    message: password,
    nonce: Buffer.from(salt, 'base64'),
    tagLength: expected.length,
    memory: Number(memory),
    passes: Number(passes),
    parallelism: Number(parallelism),
  });
  return timingSafeEqual(actual, expected);
}

function encode(bytes: Buffer) {
  return bytes.toString('base64').replace(/=+$/, '');
}
