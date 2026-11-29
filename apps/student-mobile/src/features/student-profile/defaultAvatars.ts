export const defaultAvatars = [
  { id: 'star', name: 'Pháp sư nhí', background: '#FFF0BC', image: require('../../../assets/default-avatars/avatar-star.webp') },
  { id: 'planet', name: 'Phi hành gia', background: '#EEE5FF', image: require('../../../assets/default-avatars/avatar-planet.webp') },
  { id: 'leaf', name: 'Tiên rừng', background: '#DDF6E9', image: require('../../../assets/default-avatars/avatar-leaf.webp') },
  { id: 'rocket', name: 'Nhà phát minh', background: '#FFE5F0', image: require('../../../assets/default-avatars/avatar-rocket.webp') },
  { id: 'moon', name: 'Thỏ pháp sư', background: '#E1EDFF', image: require('../../../assets/default-avatars/avatar-moon.webp') },
  { id: 'sun', name: 'Sư tử học giả', background: '#FFE8D8', image: require('../../../assets/default-avatars/avatar-sun.webp') },
  { id: 'robot', name: 'Robot toán học', background: '#DFEEFF', image: require('../../../assets/default-avatars/avatar-robot.webp') },
  { id: 'owl', name: 'Cú thông thái', background: '#F1E6FD', image: require('../../../assets/default-avatars/avatar-owl.webp') },
  { id: 'cat', name: 'Mèo thám hiểm', background: '#FFECE0', image: require('../../../assets/default-avatars/avatar-cat.webp') },
  { id: 'rabbit', name: 'Thỏ học sinh', background: '#DFF5F1', image: require('../../../assets/default-avatars/avatar-rabbit.webp') },
] as const;

export type DefaultAvatarId = typeof defaultAvatars[number]['id'];

export function findDefaultAvatar(id: string) {
  return defaultAvatars.find(avatar => avatar.id === id) ?? defaultAvatars[0];
}
