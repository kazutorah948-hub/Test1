import type { AppState, MapEntry, RosterPlayer } from '../types';

export const INITIAL_MAIN_ROSTER: RosterPlayer[] = [
  { id: 'p1', nick: 'miraX', role: 'Капитан' },
  { id: 'p2', nick: 'renzo', role: 'Снайпер' },
  { id: 'p3', nick: 'kaito', role: 'Энтри' },
  { id: 'p4', nick: 'dante', role: 'Люркер' },
  { id: 'p5', nick: 'volk', role: 'Опорник' },
];

export const INITIAL_BENCH_ROSTER: RosterPlayer[] = [
  { id: 'b1', nick: 'nord', role: 'Флекс' },
  { id: 'b2', nick: 'sova', role: 'Саппорт' },
];

function getRelativeISODate(offsetDays: number): string {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + offsetDays);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export const INITIAL_MAPS: MapEntry[] = [
  {
    id: 'mirage',
    name: 'Mirage',
    code: 'de_mirage',
    note: 'Сильный выход на A, нужна доработка коннектора',
    status: 'play',
  },
  {
    id: 'dust2',
    name: 'Dust2',
    code: 'de_dust2',
    note: 'Не хватает вариантов агрессии под лонг',
    status: 'ban',
  },
  {
    id: 'ancient',
    name: 'Ancient',
    code: 'de_ancient',
    note: 'Уверенный контроль мида с первых раундов',
    status: 'play',
  },
  {
    id: 'cache',
    name: 'Cache',
    code: 'de_cache',
    note: 'Разобрать раскидки под A main и мид-венты',
    status: 'none',
  },
  {
    id: 'inferno',
    name: 'Inferno',
    code: 'de_inferno',
    note: 'Отработать ретейки B и флешки на банан',
    status: 'none',
  },
  {
    id: 'anubis',
    name: 'Anubis',
    code: 'de_anubis',
    note: 'Доучить смоки на канал и мид-двери',
    status: 'none',
  },
  {
    id: 'nuke',
    name: 'Nuke',
    code: 'de_nuke',
    note: 'Слабая CT-сторона на улице и рампе',
    status: 'ban',
  },
];

export const INITIAL_STATE: AppState = {
  activePlayerId: 'p1',
  userMode: 'player',
  managerName: 'Артём (Менеджер)',
  mainRoster: INITIAL_MAIN_ROSTER,
  benchRoster: INITIAL_BENCH_ROSTER,
  matches: [
    {
      id: 'm-1',
      opponent: 'Nordic Pulse',
      dateISO: getRelativeISODate(0),
      time: '20:00',
      format: 'BO3',
      type: 'prac',
      mapLabel: 'Mirage / Ancient',
      responses: {
        p1: 'pending',
        p2: 'ready',
        p3: 'ready',
        p4: 'ready',
        p5: 'late',
        b1: 'ready',
        b2: 'pending',
      },
    },
    {
      id: 'm-2',
      opponent: 'RedLine Five',
      dateISO: getRelativeISODate(1),
      time: '21:30',
      format: '2 карты',
      type: 'prac',
      mapLabel: 'Inferno / Anubis',
      responses: {
        p1: 'ready',
        p2: 'ready',
        p3: 'late',
        p4: 'pending',
        p5: 'ready',
        b1: 'ready',
        b2: 'out',
      },
    },
    {
      id: 'm-3',
      opponent: 'Krakow Academy',
      dateISO: getRelativeISODate(3),
      time: '19:00',
      format: 'BO3',
      type: 'official',
      mapLabel: 'ESEA Main · Раунд 4',
      responses: {
        p1: 'ready',
        p2: 'ready',
        p3: 'ready',
        p4: 'ready',
        p5: 'pending',
        b1: 'ready',
        b2: 'ready',
      },
    },
    {
      id: 'm-4',
      opponent: 'Baltic Core',
      dateISO: getRelativeISODate(5),
      time: '20:30',
      format: 'BO1',
      type: 'prac',
      mapLabel: 'Cache (тест)',
      responses: {
        p1: 'pending',
        p2: 'ready',
        p3: 'out',
        p4: 'pending',
        p5: 'ready',
        b1: 'ready',
        b2: 'pending',
      },
    },
  ],
  maps: INITIAL_MAPS,
  demos: [
    {
      id: 'd-1',
      title: 'Разбор атаки A против IronFive (13:9)',
      url: 'https://www.faceit.com',
      map: 'mirage',
      body: 'Смотреть 4–9 раунды: хороший тайминг под смок джангл и быстрый размен из дворца.',
      createdAt: getRelativeISODate(-1),
    },
    {
      id: 'd-2',
      title: 'Контроль мида и краба за CT',
      url: 'https://www.youtube.com',
      map: 'ancient',
      body: 'Связка kaito + dante в дефолте. Молотов на вход в пещеру на 1:47.',
      createdAt: getRelativeISODate(-3),
    },
    {
      id: 'd-3',
      title: 'Защита B: сетап через ранний смок',
      url: 'https://www.hltv.org',
      map: 'inferno',
      body: 'Пересмотреть позиции volk при фаст-пуше банана на форс-бае.',
      createdAt: getRelativeISODate(-5),
    },
    {
      id: 'd-4',
      title: 'Идеи для пистолетных раундов T',
      url: '',
      map: 'anubis',
      body: 'Выход 4 человека через канал под быструю бомбу на B, люрк через мид с задержкой 8 секунд.',
      createdAt: getRelativeISODate(-6),
    },
  ],
};
