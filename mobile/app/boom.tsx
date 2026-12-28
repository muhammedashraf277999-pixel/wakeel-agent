let calm = false
export default function Boom() { if (!calm) { setTimeout(() => { calm = true }, 60_000); throw new Error('boomtest') } return null }
