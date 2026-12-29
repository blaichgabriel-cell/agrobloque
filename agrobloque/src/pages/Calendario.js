import React from 'react'
import Agenda from './Agenda'

// El calendario es la misma Agenda, abierta en su vista de mes.
export default function Calendario({ campoActivo }) {
  return <Agenda campoActivo={campoActivo} vistaInicial="calendario" titulo="Calendario" />
}
