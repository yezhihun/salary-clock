export type PetAction =
  | 'idle'
  | 'walk'
  | 'work'
  | 'sit'
  | 'sleep'
  | 'happy'
  | 'pet'
  | 'knock'
  | 'eat'
  | 'drag'
  | 'drop'
  | 'wave'
  | 'stretch'
  | 'yawn'
  | 'look'
  | 'watch'

export const PET_ACTION_DURATION: Partial<Record<PetAction, number>> = {
  happy: 900,
  pet: 1500,
  knock: 680,
  eat: 2700,
  drop: 540,
  wave: 1600,
  stretch: 2200,
  yawn: 2000,
  look: 3600,
  watch: 2400
}
