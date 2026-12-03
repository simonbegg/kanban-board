'use client'

import { useId, useState } from 'react'
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  pointerWithin,
  rectIntersection,
  type CollisionDetection,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import { RotateCcw } from 'lucide-react'
import { cn } from '@/lib/utils'

type BoardId = 'home' | 'work' | 'life'
type Lane = 'todo' | 'doing' | 'done'

interface DemoTask {
  id: string
  lane: Lane
  title: string
  description: string
  category: string
  /** Shown like the real card: "Today" or "<n>d". */
  age: string
}

// Colours come from the app's own category palette.
const CATEGORY_COLOURS: Record<string, string> = {
  Home: '#3b82f6',
  Garden: '#10b981',
  Family: '#ec4899',
  Pets: '#f59e0b',
  Social: '#8b5cf6',
  Declutter: '#06b6d4',
  Email: '#6366f1',
  Workflow: '#f97316',
  Ideas: '#eab308',
  Writing: '#d946ef',
  Digital: '#0ea5e9',
  Finance: '#22c55e',
  Errands: '#f43f5e',
  Health: '#ef4444',
  'Life admin': '#14b8a6',
}

const INITIAL_TASKS: Record<BoardId, DemoTask[]> = {
  home: [
    { id: 'h1', lane: 'todo', title: 'Audit the biscuit tin', description: 'Count biscuits, hide evidence.', category: 'Home', age: 'Today' },
    { id: 'h2', lane: 'todo', title: 'Water the introvert fern', description: "Apologise for last week's neglect.", category: 'Garden', age: '3d' },
    { id: 'h3', lane: 'todo', title: "Book Mum's tech support", description: 'Turn it off and on (with love).', category: 'Family', age: '1d' },
    { id: 'h4', lane: 'doing', title: 'Two-minute tidy', description: 'Liberate a surface area.', category: 'Home', age: 'Today' },
    { id: 'h5', lane: 'done', title: 'Walked the zoomies', description: 'Dog 1, slippers 0.', category: 'Pets', age: '2d' },
    { id: 'h6', lane: 'done', title: 'Planted mystery seeds', description: "We'll find out later what it is.", category: 'Garden', age: '6d' },
    { id: 'h7', lane: 'done', title: 'Message a mate', description: 'Two lines. Connection topped up.', category: 'Social', age: '4d' },
  ],
  work: [
    { id: 'w1', lane: 'todo', title: 'Rename 47 browser tabs', description: 'Bookmark or close like a grown-up.', category: 'Declutter', age: '5d' },
    { id: 'w2', lane: 'todo', title: 'Inbox zero-ish', description: 'Triage to five folders, breathe.', category: 'Email', age: 'Today' },
    { id: 'w3', lane: 'todo', title: "Plan a 'no-meetings' day", description: "Tell the calendar who's boss.", category: 'Workflow', age: '2d' },
    { id: 'w4', lane: 'todo', title: 'Park three ideas', description: "Capture, don't start them (yet).", category: 'Ideas', age: '1d' },
    { id: 'w5', lane: 'doing', title: 'Polish homepage copy', description: "Remove 7 adjectives and 'leverage'.", category: 'Writing', age: 'Today' },
    { id: 'w6', lane: 'done', title: 'Backed up photos', description: 'Cloud now slightly heavier.', category: 'Digital', age: '3d' },
  ],
  life: [
    { id: 'l1', lane: 'todo', title: 'Donate mystery cables', description: 'If it fits nothing, it goes.', category: 'Declutter', age: '9d' },
    { id: 'l2', lane: 'doing', title: '12-minute budget', description: 'Round up, be honest, done.', category: 'Finance', age: 'Today' },
    { id: 'l3', lane: 'done', title: 'Return library book', description: 'Dodge a 50p fine.', category: 'Errands', age: '1d' },
    { id: 'l4', lane: 'done', title: 'Book dentist', description: 'Future you will thank you.', category: 'Health', age: '4d' },
    { id: 'l5', lane: 'done', title: 'Clear car-boot Tetris', description: 'Find the missing brolly.', category: 'Life admin', age: '2d' },
  ],
}

const LANES: { id: Lane; title: string; hint: string }[] = [
  { id: 'todo', title: 'To Do', hint: 'Everything waiting' },
  { id: 'doing', title: 'Doing', hint: 'Keep this short' },
  { id: 'done', title: 'Done', hint: 'Enjoy the view' },
]

// Pointer drags use the pointer position; keyboard drags have none, so fall back to overlap.
const collisionDetection: CollisionDetection = args => {
  const hits = pointerWithin(args)
  return hits.length > 0 ? hits : rectIntersection(args)
}

const BOARDS: { id: BoardId; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'work', label: 'Work' },
  { id: 'life', label: 'Life' },
]

function CategoryBadge({ category }: { category: string }) {
  const colour = CATEGORY_COLOURS[category]
  return (
    <span
      className="inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap"
      style={colour ? { backgroundColor: `${colour}20`, color: colour, borderColor: `${colour}50` } : undefined}
    >
      {category}
    </span>
  )
}

function CardBody({ task, lifted }: { task: DemoTask; lifted?: boolean }) {
  return (
    <div
      className={cn(
        'rounded-xl border bg-card p-4 text-left text-card-foreground shadow-sm transition-shadow',
        lifted ? 'rotate-2 shadow-xl' : 'hover:shadow-md',
      )}
    >
      <h4 className={cn('text-base font-medium leading-tight', task.lane === 'done' && 'text-muted-foreground')}>
        {task.title}
      </h4>
      <p className="mt-2 mb-3 text-sm leading-relaxed text-muted-foreground">{task.description}</p>
      <div className="flex items-center justify-between gap-2">
        <CategoryBadge category={task.category} />
        <span className="text-xs text-muted-foreground">{task.age}</span>
      </div>
    </div>
  )
}

function DraggableCard({ task }: { task: DemoTask }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: task.id })
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      aria-label={`${task.title}. Drag to another lane.`}
      className={cn(
        'cursor-grab touch-manipulation select-none rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-primary active:cursor-grabbing',
        isDragging && 'opacity-30',
      )}
    >
      <CardBody task={task} />
    </div>
  )
}

function LaneColumn({ lane, tasks }: { lane: (typeof LANES)[number]; tasks: DemoTask[] }) {
  const { setNodeRef, isOver } = useDroppable({ id: lane.id })
  return (
    <div className="flex min-w-0 flex-col">
      <div className="mb-3 flex items-baseline justify-between px-1">
        <h3 className="text-lg font-semibold">
          {lane.title}
          <span className="ml-2 text-sm font-normal text-muted-foreground">{tasks.length}</span>
        </h3>
        <span className="text-xs text-muted-foreground">{lane.hint}</span>
      </div>
      <div
        ref={setNodeRef}
        className={cn(
          'flex min-h-32 flex-1 flex-col gap-3 rounded-2xl border-2 border-dashed p-3 transition-colors sm:p-4',
          isOver ? 'border-primary bg-primary/5' : 'border-border bg-muted/30',
        )}
      >
        {tasks.map(task => (
          <DraggableCard key={task.id} task={task} />
        ))}
        {tasks.length === 0 && (
          <p className="m-auto py-6 text-sm text-muted-foreground">Drop a card here</p>
        )}
      </div>
    </div>
  )
}

/** Interactive, signed-out demo of the board. Nothing is saved. */
export function DemoBoard() {
  const [board, setBoard] = useState<BoardId>('home')
  const [tasks, setTasks] = useState(INITIAL_TASKS)
  const [activeId, setActiveId] = useState<string | null>(null)
  // Stable id so dnd-kit's aria-describedby ids match between server and client render.
  const dndId = useId()

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } }),
    useSensor(KeyboardSensor),
  )

  const boardTasks = tasks[board]
  const activeTask = boardTasks.find(t => t.id === activeId) ?? null
  const changed = boardTasks !== INITIAL_TASKS[board]

  const handleDragStart = (event: DragStartEvent) => setActiveId(String(event.active.id))

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveId(null)
    const lane = event.over?.id as Lane | undefined
    if (!lane) return
    setTasks(prev => {
      const current = prev[board]
      const moving = current.find(t => t.id === event.active.id)
      if (!moving || moving.lane === lane) return prev
      // Move to the bottom of the target lane, like the real board.
      const rest = current.filter(t => t.id !== moving.id)
      return { ...prev, [board]: [...rest, { ...moving, lane }] }
    })
  }

  return (
    // No backdrop-filter/transform here: either would become the containing block for
    // DragOverlay's position:fixed and offset the dragged card from the pointer.
    <div className="rounded-3xl border bg-background p-4 shadow-2xl shadow-primary/5 sm:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Demo boards" className="inline-flex rounded-full border bg-muted/50 p-1">
          {BOARDS.map(b => (
            <button
              key={b.id}
              role="tab"
              aria-selected={board === b.id}
              onClick={() => setBoard(b.id)}
              className={cn(
                'rounded-full px-4 py-1.5 text-sm font-medium transition-colors',
                board === b.id ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {b.label}
            </button>
          ))}
        </div>
        {changed ? (
          <button
            onClick={() => setTasks(prev => ({ ...prev, [board]: INITIAL_TASKS[board] }))}
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </button>
        ) : (
          <p className="text-sm text-muted-foreground">Try it: drag a card to Done</p>
        )}
      </div>

      <DndContext
        id={dndId}
        sensors={sensors}
        collisionDetection={collisionDetection}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onDragCancel={() => setActiveId(null)}
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 sm:gap-6">
          {LANES.map(lane => (
            <LaneColumn key={lane.id} lane={lane} tasks={boardTasks.filter(t => t.lane === lane.id)} />
          ))}
        </div>
        <DragOverlay dropAnimation={null}>{activeTask ? <CardBody task={activeTask} lifted /> : null}</DragOverlay>
      </DndContext>
    </div>
  )
}
