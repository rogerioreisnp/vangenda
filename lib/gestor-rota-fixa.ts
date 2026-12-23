import { createContext, useContext } from 'react'

// O dono de empresa de rota fixa usa telas do /dashboard (Agenda, Fiado e
// Encomendas) que nasceram para o motorista individual. O layout do dashboard
// preenche este contexto para essas telas saberem que quem abriu e o dono e
// nao mostrarem o financeiro individual, que nao enxerga as despesas da empresa.
export const GestorRotaFixaContext = createContext(false)
export const useGestorRotaFixa = () => useContext(GestorRotaFixaContext)
