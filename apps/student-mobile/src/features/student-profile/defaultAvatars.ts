export const defaultAvatars = [
  { id: 'star', name: 'Pháp sư nhí', background: '#FFF0BC', rim: '#A97124', image: require('../../../assets/default-avatars/avatar-star.webp') },
  { id: 'planet', name: 'Phi hành gia', background: '#DEEFFB', rim: '#48759D', image: require('../../../assets/default-avatars/avatar-planet.webp') },
  { id: 'leaf', name: 'Tiên rừng', background: '#DDF6E9', rim: '#4C7852', image: require('../../../assets/default-avatars/avatar-leaf.webp') },
  { id: 'rocket', name: 'Nhà phát minh', background: '#FFE5F0', rim: '#A85C62', image: require('../../../assets/default-avatars/avatar-rocket.webp') },
  { id: 'moon', name: 'Thỏ pháp sư', background: '#E1EDFF', rim: '#5878AB', image: require('../../../assets/default-avatars/avatar-moon.webp') },
  { id: 'sun', name: 'Sư tử học giả', background: '#FFE8D8', rim: '#A66336', image: require('../../../assets/default-avatars/avatar-sun.webp') },
  { id: 'robot', name: 'Robot toán học', background: '#DFEEFF', rim: '#497A9F', image: require('../../../assets/default-avatars/avatar-robot.webp') },
  { id: 'owl', name: 'Cú thông thái', background: '#FAECCD', rim: '#9D5E23', image: require('../../../assets/default-avatars/avatar-owl.webp') },
  { id: 'cat', name: 'Mèo thám hiểm', background: '#FFECE0', rim: '#A06C48', image: require('../../../assets/default-avatars/avatar-cat.webp') },
  { id: 'rabbit', name: 'Thỏ học sinh', background: '#DFF5F1', rim: '#437C73', image: require('../../../assets/default-avatars/avatar-rabbit.webp') },
  { id: 'fox', name: 'Cáo khám phá', background: '#F6E9D0', rim: '#9C6237', image: require('../../../assets/default-avatars/avatar-fox.webp') },
  { id: 'penguin', name: 'Cánh cụt mê sách', background: '#DAEFF2', rim: '#456F8B', image: require('../../../assets/default-avatars/avatar-penguin.webp') },
] as const;

export type DefaultAvatarId = typeof defaultAvatars[number]['id'];

export function findDefaultAvatar(id: string) {
  return defaultAvatars.find(avatar => avatar.id === id) ?? defaultAvatars[0];
}
