import { useEffect, useState } from "react"
import { todayAsLocalDate } from "../../utils"

export function useLocalDay() {
  const [day, setDay] = useState(() => todayAsLocalDate())
  useEffect(() => {
    let timer: number
    function sync() {
      window.clearTimeout(timer)
      const now = new Date()
      setDay(todayAsLocalDate(now))
      const midnight = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
      )
      timer = window.setTimeout(sync, midnight.getTime() - now.getTime() + 50)
    }
    sync()
    document.addEventListener("visibilitychange", sync)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener("visibilitychange", sync)
    }
  }, [])
  return day
}
