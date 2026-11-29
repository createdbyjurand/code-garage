// deno-lint-ignore-file no-unversioned-import

import { z } from 'npm:zod';

///   C O N F I G

export const path = Deno.args.find(arg => !arg.startsWith('-')) ?? './';
export const watch = Deno.args.includes('--watch');
export const urlExtensions = new Set(['url']); // Object.freeze() nie zamraża zawartości Set.
export const bayCategories: Record<number, string> = {
  0: 'All',
  207: 'HD - Movies',
  208: 'HD - TV shows',
};
const thisYear = new Date().getFullYear().toString();
const previousYear = `${+thisYear - 1}`;
const nextYear = `${+thisYear + 1}`;

///   R E G E X P S

const isSeriesRegExp = /[^a-zA-Z0-9]s\d+e\d+[^a-zA-Z0-9]|[^a-zA-Z0-9]s\d+[^a-zA-Z0-9]|season/i;

///   E R R O R   M E S S A G E S

const apiBayErrorMessages = [
  'Database maintenance, please check back in 10 minutes.',
  'apibay.org | 502: Bad gateway',
] as const;

const findError = (messages: readonly string[], text: string): string | undefined => {
  const value = text.toLowerCase();
  return messages.find(message => value.includes(message.toLowerCase()));
};

///   T E X T   E N C O D E R

const encoder = new TextEncoder();
const write = (text: string): number => Deno.stdout.writeSync(encoder.encode(text));
const replaceLine = (replace: string): number => write('\x1b[2K\r' + replace);

///   C O L O R S

const ansiColor = {
  //
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  reset: '\x1b[0m',
};

///   Z O D

// Bez .strict() Zod wykrywa brak/zmianę istniejących pól, ale ignoruje nowe pola.
// Przy .strict() wykryje także dodanie pola przez ApiBay.
const PirateBayItemSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    info_hash: z.string(),
    leechers: z.string(),
    seeders: z.string(),
    size: z.string(),
    num_files: z.string(),
    username: z.string(),
    added: z.string(),
    status: z.string(),
    category: z.string(),
    imdb: z.string(),
    total_found: z.string().optional(),
  })
  .strict();
type PirateBayItem = z.infer<typeof PirateBayItemSchema>;

const PirateBayResponseSchema = z.array(PirateBayItemSchema);
// type PirateBayResponse = z.infer<typeof PirateBayResponseSchema>;

///   H E L P E R   F U N C T I O N S

const wait = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms));

const randomSeconds = (min: number, max: number): number =>
  min + Math.floor(Math.random() * (max - min + 1));

/** @example 20_000 ms / 1000 = 20 s */
const fetchWithTimeout = (url: string, timeout = 20_000): Promise<Response> =>
  fetch(url, { signal: AbortSignal.timeout(timeout) });

const formatTime = (ms: number): string => {
  const seconds = Math.ceil(ms / 1000);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return [hours, minutes, seconds % 60].map(value => value.toString().padStart(2, '0')).join(':');
};
const clearWatchStatus = () => watch && replaceLine('');

const writeWatchStatus = (next?: number): void => {
  if (!watch) return;
  const color = found.size > 0 ? ansiColor.red : ansiColor.green;
  replaceLine(
    `[   ${color}WATCH${ansiColor.reset}   ] Cycle: ${color}${cycle}${ansiColor.reset} | Request: ${color}${request}${ansiColor.reset}/${color}${urlFileNames.length}${ansiColor.reset} | Found: ${color}${found.size}${ansiColor.reset}${next === undefined ? '' : ` | Next: ${color}${formatTime(next)}${ansiColor.reset}`}`,
  );
};

const waitWatch = async (minSeconds: number, maxSeconds: number): Promise<void> => {
  const end = Date.now() + randomSeconds(minSeconds, maxSeconds) * 1000;
  while (true) {
    const remaining = end - Date.now();
    if (remaining <= 0) break;
    writeWatchStatus(remaining);
    await wait(Math.min(1000, remaining));
  }
  clearWatchStatus();
};

const waitBetweenRequests = (): Promise<void> => (watch ? waitWatch(1, 540) : Promise.resolve());
const waitBetweenCycles = (): Promise<void> => (watch ? waitWatch(540, 5400) : Promise.resolve());

/**
 * ```tss
 * export const parseURL = (url: string): string =>
 *   'https://apibay.org/q.php' + url.slice(url.indexOf('?q=')).replaceAll('+', '%20');
 */

/**
 * Algorytm Fisher–Yates
 *
 * To standardowy sposób na losowe wymieszanie elementów tablicy lub listy.
 * Działa poprzez przechodzenie listy od końca do początku i zamienianie każdego elementu
 * z losowo wybranym elementem znajdującym się przed nim (włącznie z nim samym).
 *
 * Gwarantuje to idealną losowość
 * (każda z n! możliwych permutacji ma dokładnie takie samo prawdopodobieństwo wystąpienia)
 * oraz maksymalną wydajność.
 */
const shuffle = <T>(items: T[]): T[] => {
  for (let index = items.length - 1; index > 0; index--) {
    const random = Math.floor(Math.random() * (index + 1));
    [items[index], items[random]] = [items[random], items[index]];
  }
  return items;
};

/**
 * ```tss
 * const words = (value: string): string =>
 *   value
 *     .toLowerCase()
 *     .replace(/!\([^)]+\)/g, '')
 *     .split(/[^a-z0-9!]/)
 *     .filter(word => word && !/^1080$|^![a-z0-9]+$/.test(word))
 *     .join(' ');
 */

/**
 * ```tss
 * const getFilePath = (urlFileName: string): string =>
 *   `${path.replace(/[\\/]$/, '')}\\${urlFileName}`;
 */

const root = path.replace(/[\\/]$/, '');
const getFilePath = (urlFileName: string): string => `${root}\\${urlFileName}`;

const readUrlFile = (name: string): string | undefined => {
  try {
    return Deno.readTextFileSync(getFilePath(name));
  } catch (err) {
    if (err instanceof Deno.errors.NotFound) return;
    throw err;
  }
};

///   D E S T R U C T U R E   D I R E C T O R Y   F I L E S

export let urlFileNames: string[] = [];

const readUrlFileNames = (): string[] => {
  const names: string[] = [];

  for (const { isFile, name } of Deno.readDirSync(path))
    if (isFile && urlExtensions.has(name.slice(name.lastIndexOf('.') + 1).toLowerCase()))
      names.push(name);

  return names;
};

///   C H E C K

// https://thepiratebay.org/search.php?q=Star+Trek+Starfleet+Academy+1080*&cat=0
// https://apibay.org/q.php?q=Star%20Trek%20Starfleet%20Academy%201080*&cat=0

/** `Map<fileName, file>` */
const found = new Map<string, string>();
let cycle = 0;
let request = 0;

do {
  urlFileNames = shuffle(readUrlFileNames());
  const files = new Set(urlFileNames);
  for (const file of found.keys()) if (!files.has(file)) found.delete(file);
  cycle++;
  request = 0;
  for (const [requestIndex, urlFileName] of urlFileNames.entries()) {
    request = requestIndex + 1;
    clearWatchStatus();

    /**
     * ```tss
     * let urlFile: string;
     * try {
     *   urlFile = Deno.readTextFileSync(getFilePath(urlFileName));
     * } catch (err) {
     *   if (err instanceof Deno.errors.NotFound) {
     *     found.delete(urlFileName);
     *     continue;
     *   }
     *   throw err;
     * }
     */

    const urlFile = readUrlFile(urlFileName);

    if (urlFile === undefined) {
      found.delete(urlFileName);
      continue;
    }

    if (found.has(urlFileName) && found.get(urlFileName) !== urlFile) found.delete(urlFileName);

    const url = urlFile.match(/^URL=(.+)$/m)?.[1]?.trim();

    if (!url) {
      found.delete(urlFileName);
      console.error(ansiColor.red + '[ URL NOT FOUND ]', urlFileName, ansiColor.reset);
      continue;
    }

    ///   A P I B A Y

    if (url.includes('thepiratebay') || url.includes('apibay')) {
      let params: URLSearchParams;

      try {
        params = new URL(url).searchParams;
      } catch (err) {
        found.delete(urlFileName);
        console.error(ansiColor.red + '[ INVALID URL ]', urlFileName, err, ansiColor.reset);
        continue;
      }

      const cat = params.get('cat');
      const q = params.get('q');

      if (!q) {
        found.delete(urlFileName);
        continue;
      }

      const isSeries = isSeriesRegExp.test(q ?? '');

      if (!isSeries) {
        const fileWords = urlFileName
          .toLowerCase()
          .split(/[^a-zA-Z0-9]/)
          .filter(e => [/url/].some(re => !re.test(e)))
          .join(' ')
          .trim();
        const qWords = q
          .toLowerCase()
          .replace(/!\([^\)]+\)/g, '')
          .split(/[^a-zA-Z0-9!]/)
          .filter(e => [/1080|![a-zA-Z0-9]+/].some(re => !re.test(e)))
          .join(' ')
          .trim();
        if (fileWords !== qWords) {
          console.warn(ansiColor.yellow + '[ PIRATEBAY ] FILENAME AND Q MISMATCH', ansiColor.reset);
          console.warn(ansiColor.yellow + '    filename:', urlFileName, ansiColor.reset);
          console.warn(ansiColor.yellow + '        └─ q:', qWords, ansiColor.reset);
        }
      }

      const urls = ['https://apibay.org/q.php?' + params.toString().replaceAll('+', '%20')];
      if (cat && (+cat === 0 || +cat === 207) && !/s\d{2}[^a-z0-9]?e(?!00)\d{2}/i.test(q)) {
        if (q.includes(previousYear)) {
          urls.push(urls[0].replace(previousYear, thisYear));
          urls.sort();
        } else if (q.includes(thisYear)) {
          urls.push(urls[0].replace(thisYear, previousYear));
          urls.push(urls[0].replace(thisYear, nextYear));
          urls.sort();
        } else if (q.includes(nextYear)) {
          urls.push(urls[0].replace(nextYear, thisYear));
          urls.sort();
        }
      }

      const isEpisodeZero = q.match(/[^a-zA-Z1-9]s\d+e(\d+)[^a-zA-Z0-9]/i)?.[1]?.trim() === '00';

      if (isEpisodeZero) {
        const starURL = urls[0].replace(/([^a-zA-Z1-9]s\d+)e00([^a-zA-Z0-9])/i, '$1*$2');
        // console.log('Adding URL:', starURL);
        urls.push(starURL);
        urls.sort();
      }

      let fileFound = false;
      let completed = 0;

      for (const u of urls)
        try {
          const currentQ = new URL(u).searchParams.get('q');
          if (!currentQ) continue;

          clearWatchStatus();

          console.log('[ PIRATEBAY ]', currentQ, cat ? '( ' + bayCategories[+cat] + ' )' : '');

          if (q.split(/\s+/).length > 8) {
            console.warn(
              ansiColor.yellow +
                // '[ PIRATEBAY ]' +
                '              └─ Warning: search query too long (apibay returns no results for q with more than 8 params)',
              ansiColor.reset,
            );
          }

          /**
           * ```tss
           * try {
           *   const latestUrlFile = Deno.readTextFileSync(getFilePath(urlFileName));
           *   if (latestUrlFile !== urlFile) {
           *     found.delete(urlFileName);
           *     continue;
           *   }
           * } catch (err) {
           *   if (err instanceof Deno.errors.NotFound) {
           *     found.delete(urlFileName);
           *     continue;
           *   }
           *   throw err;
           * }
           */

          if (readUrlFile(urlFileName) !== urlFile) {
            found.delete(urlFileName);
            break;
          }

          const res = await fetchWithTimeout(u);

          // console.log('[ PIRATEBAY ]', { u, res });
          const contentType = res.headers.get('content-type') || '';

          if (!contentType.includes('application/json')) {
            const html = await res.text();

            /**
             * ```ts
             * try {
             *   if (Deno.readTextFileSync(getFilePath(urlFileName)) !== urlFile)
             *     found.delete(urlFileName);
             * } catch (err) {
             *   if (err instanceof Deno.errors.NotFound) found.delete(urlFileName);
             *   throw err;
             * }
             */

            if (readUrlFile(urlFileName) !== urlFile) {
              found.delete(urlFileName);
              break;
            }

            const error = findError(apiBayErrorMessages, html);

            if (error) {
              console.error(ansiColor.red + '              └─', error, ansiColor.reset);
            } else {
              console.error(ansiColor.red + '[ APIBAY UNKNOWN ERROR ]', html, ansiColor.reset);
            }

            continue;
          }

          const json = await res.json();

          /**
           * ```tss
           * let latestUrlFile: string;
           * try {
           *   latestUrlFile = Deno.readTextFileSync(getFilePath(urlFileName));
           * } catch (err) {
           *   if (err instanceof Deno.errors.NotFound) found.delete(urlFileName);
           *   throw err;
           * }
           * if (latestUrlFile !== urlFile) {
           *   found.delete(urlFileName);
           *   continue;
           * }
           */

          if (readUrlFile(urlFileName) !== urlFile) {
            found.delete(urlFileName);
            break;
          }

          // console.log('Status:', res.status);
          const parsed = PirateBayResponseSchema.safeParse(json);

          if (parsed.success) {
            completed++;

            /**
             * ```ts
             * const items = parsed.data
             *   .filter(
             *     (d: PirateBayItem) => d.status === 'vip' || d.status === 'trusted',
             *     // && isSeries === isSeriesRegExp.test(d.name),
             *   )
             *   .sort(
             *     (a: PirateBayItem, b: PirateBayItem) =>
             *       Number(b.added ?? 0) - Number(a.added ?? 0),
             *   );
             */

            const items = parsed.data
              .filter((d: PirateBayItem) => d.status === 'vip' || d.status === 'trusted')
              .sort((a: PirateBayItem, b: PirateBayItem) => Number(b.added) - Number(a.added));

            fileFound ||= items.length > 0;
            if (fileFound) found.set(urlFileName, urlFile);

            clearWatchStatus();

            /**
             * ```tss
             * const data = items
             *   // .map((d: PirateBayItem) => [
             *   //   new Date(d.added * 1000).toLocaleString('sv-SE'),
             *   //   d.name,
             *   //   d.seeders,
             *   // ])
             *   .reduce(
             *     (acc: Record<string, { name: string; seeders: string }>, d: PirateBayItem) => {
             *       acc[new Date(Number(d.added) * 1000).toLocaleString('sv-SE')] = {
             *         name: d.name,
             *         seeders: d.seeders,
             *       };
             *       return acc;
             *     },
             *     {},
             *   );
             * Object.keys(data).length !== 0 && console.table(data);
             */

            const data = items.map(({ added, name, seeders }) => ({
              added: new Date(Number(added) * 1000).toLocaleString('sv-SE'),
              name,
              seeders,
            }));

            data.length && console.table(data);

            /**
             * ```tss
             * } else {
             *   console.error(
             *     ansiColor.red + '[ PIRATEBAY ] Unexpected response:',
             *     json,
             *     ansiColor.reset,
             *   );
             * }
             */
          } else {
            const issues = parsed.error.issues.map(issue =>
              issue.code === 'unrecognized_keys'
                ? {
                    path: issue.path,
                    newFields: issue.keys,
                    message: issue.message,
                  }
                : issue,
            );

            console.error(
              ansiColor.red,
              '[ PIRATEBAY ] Unexpected response:',
              issues,
              json,
              ansiColor.reset,
            );
          }
        } catch (err) {
          console.error(ansiColor.red + '[ PIRATEBAY TRY CATCH ERROR ]', err, ansiColor.reset);
        } finally {
          if (watch) {
            clearWatchStatus();
            await waitBetweenRequests();
          }
        }
      if (completed === urls.length && !fileFound) found.delete(urlFileName);
    } else {
      found.delete(urlFileName);
      console.error(ansiColor.red + '[ IF URL ERROR ]', urlFileName, ansiColor.reset);
    }
  }

  if (watch) {
    clearWatchStatus();
    await waitBetweenCycles();
  }
} while (watch);
