// Комнаты Ниши: название, настроение, цвета и стартовый микс слоёв.
export const LAYERS = {
  rain: 'Дождь', thunder: 'Гром', fire: 'Огонь', wind: 'Ветер', leaves: 'Листва',
  birds: 'Птицы', stream: 'Ручей', sea: 'Волны', train: 'Колёса', crickets: 'Сверчки', pad: 'Мелодия',
};

export const ROOMS = [
  {
    id: 'rain', name: 'Дождь у окна', short: 'Дождь',
    mood: 'Город за стеклом, гроза где-то далеко. Для долгой работы без отвлечений.',
    use: 'работа', color: '#3E5C76', soft: '#A9BED0',
    mix: { rain: 0.75, thunder: 0.45 },
  },
  {
    id: 'fire', name: 'Камин', short: 'Камин',
    mood: 'Потрескивание поленьев и тёплый гул. Для чтения и тихих вечеров.',
    use: 'чтение', color: '#B9482A', soft: '#EBC3A0',
    mix: { fire: 0.8, wind: 0.22, pad: 0.3 },
  },
  {
    id: 'forest', name: 'Утренний лес', short: 'Лес',
    mood: 'Ручей, листва и птицы, которые не повторяются. Для учёбы и свежей головы.',
    use: 'учёба', color: '#4F6B3A', soft: '#C9D1A6',
    mix: { wind: 0.3, leaves: 0.45, birds: 0.6, stream: 0.4 },
  },
  {
    id: 'sea', name: 'Прибой', short: 'Прибой',
    mood: 'Волна набегает каждые восемь секунд — дыхание само подстраивается.',
    use: 'тревога', color: '#1F6F73', soft: '#A8D3C9',
    mix: { sea: 0.85, wind: 0.2 },
  },
  {
    id: 'train', name: 'Ночной поезд', short: 'Поезд',
    mood: 'Стук колёс, дождь по стеклу купе. Для дороги и для сна.',
    use: 'сон', color: '#C8931A', soft: '#EED9A2',
    mix: { train: 0.8, rain: 0.25 },
  },
  {
    id: 'night', name: 'Летняя ночь', short: 'Ночь',
    mood: 'Сверчки, тёплый воздух и редкие ноты. Чтобы уснуть без мыслей.',
    use: 'сон', color: '#2E3160', soft: '#D9CCE8',
    mix: { crickets: 0.55, wind: 0.14, pad: 0.4 },
  },
];

export const roomById = (id) => ROOMS.find((r) => r.id === id) || ROOMS[0];
