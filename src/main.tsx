import { zodResolver } from "@hookform/resolvers/zod";
import {
  Building2,
  CalendarPlus,
  DatabaseBackup,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from "lucide-react";
import type { ReactNode } from "react";
import { StrictMode, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { useForm } from "react-hook-form";
import { createHashRouter, Link, RouterProvider, useNavigate, useParams } from "react-router";
import { z } from "zod";
import App from "./App.tsx";
import "./index.css";

const roomSchema = z.object({
  id: z.number().int().positive(),
  name: z.string(),
  capacity: z.number().int().positive(),
  description: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const reservationSchema = z.object({
  id: z.number().int().positive(),
  roomId: z.number().int().positive(),
  roomName: z.string(),
  title: z.string(),
  startAt: z.string(),
  endAt: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const storedDataSchema = z.object({
  rooms: z.array(roomSchema),
  reservations: z.array(reservationSchema),
  nextRoomId: z.number().int().positive(),
  nextReservationId: z.number().int().positive(),
});

type Room = z.infer<typeof roomSchema>;
type Reservation = z.infer<typeof reservationSchema>;
type StoredData = z.infer<typeof storedDataSchema>;

const roomFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "会議室名を入力してください")
    .max(100, "会議室名は100文字以内で入力してください"),
  capacity: z.coerce
    .number()
    .int("定員は整数で入力してください")
    .min(1, "定員は1名以上で入力してください"),
  description: z.string().trim().max(500, "備考は500文字以内で入力してください").optional(),
});

type RoomFormInput = z.input<typeof roomFormSchema>;
type RoomFormValues = z.infer<typeof roomFormSchema>;

const reservationFormSchema = z
  .object({
    roomId: z.coerce.number().int("会議室を選択してください").min(1, "会議室を選択してください"),
    title: z
      .string()
      .trim()
      .min(1, "予約名を入力してください")
      .max(100, "予約名は100文字以内で入力してください"),
    startAt: z.string().min(1, "開始日時を入力してください"),
    endAt: z.string().min(1, "終了日時を入力してください"),
  })
  .refine((values) => new Date(values.startAt).getTime() < new Date(values.endAt).getTime(), {
    message: "終了日時は開始日時より後にしてください",
    path: ["endAt"],
  });

type ReservationFormInput = z.input<typeof reservationFormSchema>;
type ReservationFormValues = z.infer<typeof reservationFormSchema>;

const storageKey = "meeting-room-static-v1";

const router = createHashRouter([
  {
    path: "/",
    element: <App />,
    children: [
      {
        index: true,
        element: <DashboardPage />,
      },
      {
        path: "rooms",
        element: <RoomsPage />,
      },
      {
        path: "rooms/new",
        element: <CreateRoomPage />,
      },
      {
        path: "rooms/:roomId/edit",
        element: <EditRoomPage />,
      },
      {
        path: "reservations",
        element: <ReservationsPage />,
      },
      {
        path: "settings",
        element: <SettingsPage />,
      },
    ],
  },
]);

function DashboardPage() {
  const [data] = useState(() => loadData());
  const todaysReservationCount = data.reservations.filter((reservation) =>
    isSameLocalDate(new Date(reservation.startAt), new Date()),
  ).length;
  const nextReservation = data.reservations
    .filter((reservation) => new Date(reservation.startAt).getTime() >= Date.now())
    .sort(compareReservations)[0];

  return (
    <section className="space-y-6">
      <div className="grid gap-4 md:grid-cols-3">
        <SummaryCard label="登録済み会議室" value={`${data.rooms.length}`} />
        <SummaryCard label="本日の予約" value={`${todaysReservationCount}`} />
        <SummaryCard
          label="次の予約"
          value={nextReservation ? formatShortTime(nextReservation.startAt) : "-"}
        />
      </div>
      <div className="border border-gray-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-semibold">会議室予約管理</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-gray-600">
          会議室、定員、予約枠を管理できます。予約は同じ会議室の時間帯が重複しないように登録されます。
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <PrimaryLink to="/rooms" icon={<BuildingIcon />}>
            会議室を見る
          </PrimaryLink>
          <SecondaryLink to="/reservations" icon={<CalendarPlus size={16} />}>
            予約を作成
          </SecondaryLink>
        </div>
      </div>
    </section>
  );
}

function RoomsPage() {
  const [rooms, setRooms] = useState(() => store.listRooms());
  const [deleteErrorMessage, setDeleteErrorMessage] = useState<string | null>(null);

  function handleDeleteRoom(room: Room) {
    const shouldDelete = window.confirm(`${room.name}を削除しますか？関連する予約も削除されます。`);
    if (!shouldDelete) {
      return;
    }

    const result = store.deleteRoom(room.id);
    if (!result.ok) {
      setDeleteErrorMessage(result.message);
      return;
    }

    setRooms(store.listRooms());
    setDeleteErrorMessage(null);
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold">会議室一覧</h1>
          <p className="mt-1 text-sm text-gray-600">利用できる会議室です。</p>
        </div>
        <PrimaryLink to="/rooms/new" icon={<Plus size={16} />}>
          会議室を追加
        </PrimaryLink>
      </div>
      {rooms.length === 0 ? (
        <EmptyPanel>登録済みの会議室はありません。</EmptyPanel>
      ) : (
        <div className="space-y-3">
          {deleteErrorMessage ? <ErrorPanel>{deleteErrorMessage}</ErrorPanel> : null}
          <div className="overflow-hidden border border-gray-200 bg-white shadow-sm">
            <table className="min-w-full divide-y divide-gray-200 text-left text-sm">
              <thead className="bg-gray-50 text-xs font-semibold uppercase text-gray-500">
                <tr>
                  <th className="px-4 py-3">会議室名</th>
                  <th className="px-4 py-3">定員</th>
                  <th className="px-4 py-3">備考</th>
                  <th className="px-4 py-3">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {rooms.map((room) => (
                  <tr key={room.id}>
                    <td className="px-4 py-4 font-medium">{room.name}</td>
                    <td className="px-4 py-4 text-gray-700">{room.capacity}名</td>
                    <td className="px-4 py-4 text-gray-600">{room.description ?? "-"}</td>
                    <td className="px-4 py-4">
                      <div className="flex flex-wrap gap-2">
                        <IconLink ariaLabel={`${room.name}を編集`} to={`/rooms/${room.id}/edit`}>
                          <Pencil size={16} />
                          <span>編集</span>
                        </IconLink>
                        <DangerButton onClick={() => handleDeleteRoom(room)}>
                          <Trash2 size={16} />
                          <span>削除</span>
                        </DangerButton>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}

function ReservationsPage() {
  const [rooms, setRooms] = useState(() => store.listRooms());
  const [reservations, setReservations] = useState(() => store.listReservations());
  const [submitErrorMessage, setSubmitErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const {
    formState: { errors, isSubmitting },
    handleSubmit,
    register,
    reset,
  } = useForm<ReservationFormInput, undefined, ReservationFormValues>({
    resolver: zodResolver(reservationFormSchema),
    defaultValues: {
      roomId: 0,
      title: "",
      startAt: "",
      endAt: "",
    },
  });

  function refresh() {
    setRooms(store.listRooms());
    setReservations(store.listReservations());
  }

  async function onSubmit(values: ReservationFormValues) {
    setSubmitErrorMessage(null);
    setSuccessMessage(null);

    const result = store.createReservation({
      roomId: values.roomId,
      title: values.title,
      startAt: new Date(values.startAt).toISOString(),
      endAt: new Date(values.endAt).toISOString(),
    });

    if (!result.ok) {
      setSubmitErrorMessage(result.message);
      return;
    }

    refresh();
    reset({
      roomId: 0,
      title: "",
      startAt: "",
      endAt: "",
    });
    setSuccessMessage("予約を登録しました。");
  }

  function handleDeleteReservation(reservation: Reservation) {
    const shouldDelete = window.confirm(`${reservation.title}を削除しますか？`);
    if (!shouldDelete) {
      return;
    }

    const result = store.deleteReservation(reservation.id);
    if (!result.ok) {
      setSubmitErrorMessage(result.message);
      return;
    }

    refresh();
    setSuccessMessage("予約を削除しました。");
  }

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">予約管理</h1>
        <p className="mt-1 text-sm text-gray-600">会議室の予定を登録し、確認します。</p>
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,380px)_1fr]">
        <form
          className="border border-gray-200 bg-white p-6 shadow-sm"
          onSubmit={handleSubmit(onSubmit)}
        >
          <div>
            <h2 className="text-lg font-semibold">予約登録</h2>
            <p className="mt-1 text-sm text-gray-600">重複する時間帯は登録できません。</p>
          </div>
          <div className="mt-5 grid gap-5">
            <label className="grid gap-2">
              <span className="text-sm font-medium text-gray-700">会議室</span>
              <select
                className="h-10 rounded-md border border-gray-300 bg-white px-3 text-sm outline-none transition focus:border-teal-700 focus:ring-2 focus:ring-teal-700/20"
                aria-invalid={errors.roomId ? "true" : "false"}
                {...register("roomId")}
              >
                <option value={0}>選択してください</option>
                {rooms.map((room) => (
                  <option key={room.id} value={room.id}>
                    {room.name}
                  </option>
                ))}
              </select>
              {errors.roomId ? <FieldError>{errors.roomId.message}</FieldError> : null}
            </label>
            <label className="grid gap-2">
              <span className="text-sm font-medium text-gray-700">予約名</span>
              <input
                type="text"
                className="h-10 rounded-md border border-gray-300 px-3 text-sm outline-none transition placeholder:text-gray-400 focus:border-teal-700 focus:ring-2 focus:ring-teal-700/20"
                placeholder="週次定例"
                aria-invalid={errors.title ? "true" : "false"}
                {...register("title")}
              />
              {errors.title ? <FieldError>{errors.title.message}</FieldError> : null}
            </label>
            <label className="grid gap-2">
              <span className="text-sm font-medium text-gray-700">開始日時</span>
              <input
                type="datetime-local"
                className="h-10 rounded-md border border-gray-300 px-3 text-sm outline-none transition focus:border-teal-700 focus:ring-2 focus:ring-teal-700/20"
                aria-invalid={errors.startAt ? "true" : "false"}
                {...register("startAt")}
              />
              {errors.startAt ? <FieldError>{errors.startAt.message}</FieldError> : null}
            </label>
            <label className="grid gap-2">
              <span className="text-sm font-medium text-gray-700">終了日時</span>
              <input
                type="datetime-local"
                className="h-10 rounded-md border border-gray-300 px-3 text-sm outline-none transition focus:border-teal-700 focus:ring-2 focus:ring-teal-700/20"
                aria-invalid={errors.endAt ? "true" : "false"}
                {...register("endAt")}
              />
              {errors.endAt ? <FieldError>{errors.endAt.message}</FieldError> : null}
            </label>
          </div>
          {submitErrorMessage ? (
            <ErrorPanel className="mt-5">{submitErrorMessage}</ErrorPanel>
          ) : null}
          {successMessage ? <SuccessPanel className="mt-5">{successMessage}</SuccessPanel> : null}
          <button
            type="submit"
            disabled={isSubmitting || rooms.length === 0}
            className="mt-6 inline-flex h-10 items-center justify-center gap-2 rounded-md bg-teal-700 px-4 text-sm font-medium text-white shadow-sm transition hover:bg-teal-800 focus:outline-none focus:ring-2 focus:ring-teal-700 focus:ring-offset-2 disabled:cursor-not-allowed disabled:bg-gray-400"
          >
            <CalendarPlus size={16} />
            {isSubmitting ? "登録中" : "予約する"}
          </button>
        </form>
        <div className="overflow-hidden border border-gray-200 bg-white shadow-sm">
          <table className="min-w-full divide-y divide-gray-200 text-left text-sm">
            <thead className="bg-gray-50 text-xs font-semibold uppercase text-gray-500">
              <tr>
                <th className="px-4 py-3">予約名</th>
                <th className="px-4 py-3">会議室</th>
                <th className="px-4 py-3">開始</th>
                <th className="px-4 py-3">終了</th>
                <th className="px-4 py-3">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {reservations.length === 0 ? (
                <tr>
                  <td className="px-4 py-6 text-gray-600" colSpan={5}>
                    登録済みの予約はありません。
                  </td>
                </tr>
              ) : (
                reservations.map((reservation) => (
                  <tr key={reservation.id}>
                    <td className="px-4 py-4 font-medium">{reservation.title}</td>
                    <td className="px-4 py-4 text-gray-700">{reservation.roomName}</td>
                    <td className="px-4 py-4 text-gray-700">
                      {formatReservationDateTime(reservation.startAt)}
                    </td>
                    <td className="px-4 py-4 text-gray-700">
                      {formatReservationDateTime(reservation.endAt)}
                    </td>
                    <td className="px-4 py-4">
                      <DangerButton onClick={() => handleDeleteReservation(reservation)}>
                        <Trash2 size={16} />
                        <span>削除</span>
                      </DangerButton>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

function CreateRoomPage() {
  const navigate = useNavigate();
  const [submitErrorMessage, setSubmitErrorMessage] = useState<string | null>(null);
  const {
    formState: { errors, isSubmitting },
    handleSubmit,
    register,
  } = useForm<RoomFormInput, undefined, RoomFormValues>({
    resolver: zodResolver(roomFormSchema),
    defaultValues: {
      name: "",
      capacity: 1,
      description: "",
    },
  });

  async function onSubmit(values: RoomFormValues) {
    setSubmitErrorMessage(null);
    const result = store.createRoom(values);

    if (!result.ok) {
      setSubmitErrorMessage(result.message);
      return;
    }

    navigate("/rooms");
  }

  return (
    <section className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold">会議室登録</h1>
        <p className="mt-1 text-sm text-gray-600">利用できる会議室を追加します。</p>
      </div>
      <RoomForm
        errors={errors}
        isSubmitting={isSubmitting}
        onSubmit={handleSubmit(onSubmit)}
        register={register}
        submitErrorMessage={submitErrorMessage}
        submitLabel="登録する"
        submittingLabel="登録中"
      />
    </section>
  );
}

function EditRoomPage() {
  const navigate = useNavigate();
  const { roomId } = useParams();
  const parsedRoomId = Number(roomId);
  const room = useMemo(
    () =>
      Number.isInteger(parsedRoomId) && parsedRoomId > 0 ? store.getRoom(parsedRoomId) : undefined,
    [parsedRoomId],
  );
  const [submitErrorMessage, setSubmitErrorMessage] = useState<string | null>(null);
  const {
    formState: { errors, isSubmitting },
    handleSubmit,
    register,
  } = useForm<RoomFormInput, undefined, RoomFormValues>({
    resolver: zodResolver(roomFormSchema),
    defaultValues: {
      name: room?.name ?? "",
      capacity: room?.capacity ?? 1,
      description: room?.description ?? "",
    },
  });

  async function onSubmit(values: RoomFormValues) {
    setSubmitErrorMessage(null);
    const result = store.updateRoom(parsedRoomId, values);

    if (!result.ok) {
      setSubmitErrorMessage(result.message);
      return;
    }

    navigate("/rooms");
  }

  return (
    <section className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold">会議室編集</h1>
        <p className="mt-1 text-sm text-gray-600">登録済み会議室の内容を更新します。</p>
      </div>
      {!room ? (
        <div className="space-y-4 border border-red-200 bg-red-50 p-6 text-sm text-red-700 shadow-sm">
          <p>指定された会議室が見つかりません。</p>
          <SecondaryLink to="/rooms" icon={<BuildingIcon />}>
            一覧に戻る
          </SecondaryLink>
        </div>
      ) : (
        <RoomForm
          errors={errors}
          isSubmitting={isSubmitting}
          onSubmit={handleSubmit(onSubmit)}
          register={register}
          submitErrorMessage={submitErrorMessage}
          submitLabel="更新する"
          submittingLabel="更新中"
        />
      )}
    </section>
  );
}

function RoomForm({
  errors,
  isSubmitting,
  onSubmit,
  register,
  submitErrorMessage,
  submitLabel,
  submittingLabel,
}: {
  errors: ReturnType<
    typeof useForm<RoomFormInput, undefined, RoomFormValues>
  >["formState"]["errors"];
  isSubmitting: boolean;
  onSubmit: () => void;
  register: ReturnType<typeof useForm<RoomFormInput, undefined, RoomFormValues>>["register"];
  submitErrorMessage: string | null;
  submitLabel: string;
  submittingLabel: string;
}) {
  return (
    <form className="border border-gray-200 bg-white p-6 shadow-sm" onSubmit={onSubmit}>
      <div className="grid gap-5">
        <label className="grid gap-2">
          <span className="text-sm font-medium text-gray-700">会議室名</span>
          <input
            type="text"
            className="h-10 rounded-md border border-gray-300 px-3 text-sm outline-none transition placeholder:text-gray-400 focus:border-teal-700 focus:ring-2 focus:ring-teal-700/20"
            placeholder="大会議室"
            aria-invalid={errors.name ? "true" : "false"}
            {...register("name")}
          />
          {errors.name ? <FieldError>{errors.name.message}</FieldError> : null}
        </label>
        <label className="grid gap-2 sm:max-w-48">
          <span className="text-sm font-medium text-gray-700">定員</span>
          <input
            type="number"
            className="h-10 rounded-md border border-gray-300 px-3 text-sm outline-none transition placeholder:text-gray-400 focus:border-teal-700 focus:ring-2 focus:ring-teal-700/20"
            min="1"
            aria-invalid={errors.capacity ? "true" : "false"}
            {...register("capacity")}
          />
          {errors.capacity ? <FieldError>{errors.capacity.message}</FieldError> : null}
        </label>
        <label className="grid gap-2">
          <span className="text-sm font-medium text-gray-700">備考</span>
          <textarea
            className="min-h-28 rounded-md border border-gray-300 px-3 py-2 text-sm outline-none transition placeholder:text-gray-400 focus:border-teal-700 focus:ring-2 focus:ring-teal-700/20"
            placeholder="モニター、ホワイトボードあり"
            aria-invalid={errors.description ? "true" : "false"}
            {...register("description")}
          />
          {errors.description ? <FieldError>{errors.description.message}</FieldError> : null}
        </label>
      </div>
      {submitErrorMessage ? <ErrorPanel className="mt-5">{submitErrorMessage}</ErrorPanel> : null}
      <div className="mt-6 flex flex-wrap gap-3">
        <button
          type="submit"
          disabled={isSubmitting}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-teal-700 px-4 text-sm font-medium text-white shadow-sm transition hover:bg-teal-800 focus:outline-none focus:ring-2 focus:ring-teal-700 focus:ring-offset-2 disabled:cursor-not-allowed disabled:bg-gray-400"
        >
          <Save size={16} />
          {isSubmitting ? submittingLabel : submitLabel}
        </button>
        <SecondaryLink to="/rooms" icon={<BuildingIcon />}>
          キャンセル
        </SecondaryLink>
      </div>
    </form>
  );
}

function SettingsPage() {
  const [message, setMessage] = useState<string | null>(null);

  function handleReset() {
    const shouldReset = window.confirm("初期データに戻しますか？");
    if (!shouldReset) {
      return;
    }

    saveData(createInitialData());
    setMessage("初期データに戻しました。");
  }

  function handleBackup() {
    const backup = JSON.stringify(loadData(), null, 2);
    void navigator.clipboard.writeText(backup);
    setMessage("バックアップをクリップボードにコピーしました。");
  }

  return (
    <section className="border border-gray-200 bg-white p-6 shadow-sm">
      <h1 className="text-2xl font-semibold">設定</h1>
      <div className="mt-6 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={handleBackup}
          className="inline-flex h-10 items-center gap-2 rounded-md border border-gray-300 bg-white px-4 text-sm font-medium text-gray-700 transition hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-teal-700 focus:ring-offset-2"
        >
          <DatabaseBackup size={16} />
          バックアップ
        </button>
        <button
          type="button"
          onClick={handleReset}
          className="inline-flex h-10 items-center gap-2 rounded-md border border-red-200 bg-white px-4 text-sm font-medium text-red-700 transition hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-red-600 focus:ring-offset-2"
        >
          <RotateCcw size={16} />
          初期化
        </button>
      </div>
      {message ? <SuccessPanel className="mt-5">{message}</SuccessPanel> : null}
    </section>
  );
}

function SummaryCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="border border-gray-200 bg-white p-5 shadow-sm">
      <p className="text-sm font-medium text-gray-600">{label}</p>
      <p className="mt-2 text-3xl font-semibold">{value}</p>
    </div>
  );
}

function EmptyPanel({ children }: { children: string }) {
  return (
    <div className="border border-gray-200 bg-white p-6 text-sm text-gray-600 shadow-sm">
      {children}
    </div>
  );
}

function ErrorPanel({ children, className = "" }: { children: string; className?: string }) {
  return (
    <div
      className={`rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 ${className}`}
    >
      {children}
    </div>
  );
}

function SuccessPanel({ children, className = "" }: { children: string; className?: string }) {
  return (
    <div
      className={`rounded-md border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-800 ${className}`}
    >
      {children}
    </div>
  );
}

function FieldError({ children }: { children: string | undefined }) {
  return children ? <span className="text-sm text-red-700">{children}</span> : null;
}

function PrimaryLink({ children, icon, to }: { children: string; icon: ReactNode; to: string }) {
  return (
    <Link
      to={to}
      className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-teal-700 px-4 text-sm font-medium text-white shadow-sm transition hover:bg-teal-800 focus:outline-none focus:ring-2 focus:ring-teal-700 focus:ring-offset-2"
    >
      {icon}
      {children}
    </Link>
  );
}

function SecondaryLink({ children, icon, to }: { children: string; icon: ReactNode; to: string }) {
  return (
    <Link
      to={to}
      className="inline-flex h-10 items-center justify-center gap-2 rounded-md border border-gray-300 bg-white px-4 text-sm font-medium text-gray-700 transition hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-teal-700 focus:ring-offset-2"
    >
      {icon}
      {children}
    </Link>
  );
}

function IconLink({
  ariaLabel,
  children,
  to,
}: {
  ariaLabel: string;
  children: ReactNode;
  to: string;
}) {
  return (
    <Link
      aria-label={ariaLabel}
      to={to}
      className="inline-flex h-9 items-center justify-center gap-2 rounded-md border border-gray-300 bg-white px-3 text-sm font-medium text-gray-700 transition hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-teal-700 focus:ring-offset-2"
    >
      {children}
    </Link>
  );
}

function DangerButton({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex h-9 items-center justify-center gap-2 rounded-md border border-red-200 bg-white px-3 text-sm font-medium text-red-700 transition hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-red-600 focus:ring-offset-2"
    >
      {children}
    </button>
  );
}

function BuildingIcon() {
  return <Building2 size={16} />;
}

type Result<T> = { ok: true; value: T } | { ok: false; message: string };

const store = {
  listRooms() {
    return loadData().rooms.sort(compareRooms);
  },
  getRoom(id: number) {
    return loadData().rooms.find((room) => room.id === id);
  },
  createRoom(values: RoomFormValues): Result<Room> {
    const data = loadData();
    const now = new Date().toISOString();
    const room: Room = {
      id: data.nextRoomId,
      name: values.name.trim(),
      capacity: values.capacity,
      description: normalizeOptionalText(values.description),
      createdAt: now,
      updatedAt: now,
    };

    data.rooms.push(room);
    data.nextRoomId += 1;
    saveData(data);

    return { ok: true, value: room };
  },
  updateRoom(id: number, values: RoomFormValues): Result<Room> {
    const data = loadData();
    const roomIndex = data.rooms.findIndex((room) => room.id === id);
    if (roomIndex < 0) {
      return { ok: false, message: "指定された会議室が見つかりません。" };
    }

    const currentRoom = data.rooms[roomIndex];
    const updatedRoom: Room = {
      ...currentRoom,
      name: values.name.trim(),
      capacity: values.capacity,
      description: normalizeOptionalText(values.description),
      updatedAt: new Date().toISOString(),
    };
    data.rooms[roomIndex] = updatedRoom;
    data.reservations = data.reservations.map((reservation) =>
      reservation.roomId === id ? { ...reservation, roomName: updatedRoom.name } : reservation,
    );
    saveData(data);

    return { ok: true, value: updatedRoom };
  },
  deleteRoom(id: number): Result<Room> {
    const data = loadData();
    const room = data.rooms.find((currentRoom) => currentRoom.id === id);
    if (!room) {
      return { ok: false, message: "指定された会議室が見つかりません。" };
    }

    data.rooms = data.rooms.filter((currentRoom) => currentRoom.id !== id);
    data.reservations = data.reservations.filter((reservation) => reservation.roomId !== id);
    saveData(data);

    return { ok: true, value: room };
  },
  listReservations() {
    return loadData().reservations.sort(compareReservations);
  },
  createReservation(values: {
    roomId: number;
    title: string;
    startAt: string;
    endAt: string;
  }): Result<Reservation> {
    const data = loadData();
    const room = data.rooms.find((currentRoom) => currentRoom.id === values.roomId);
    if (!room) {
      return { ok: false, message: "指定された会議室が見つかりません。" };
    }

    if (hasOverlappingReservation(data.reservations, values.roomId, values.startAt, values.endAt)) {
      return { ok: false, message: "指定された時間帯は既に予約されています。" };
    }

    const now = new Date().toISOString();
    const reservation: Reservation = {
      id: data.nextReservationId,
      roomId: room.id,
      roomName: room.name,
      title: values.title.trim(),
      startAt: values.startAt,
      endAt: values.endAt,
      createdAt: now,
      updatedAt: now,
    };

    data.reservations.push(reservation);
    data.nextReservationId += 1;
    saveData(data);

    return { ok: true, value: reservation };
  },
  deleteReservation(id: number): Result<Reservation> {
    const data = loadData();
    const reservation = data.reservations.find(
      (currentReservation) => currentReservation.id === id,
    );
    if (!reservation) {
      return { ok: false, message: "指定された予約が見つかりません。" };
    }

    data.reservations = data.reservations.filter(
      (currentReservation) => currentReservation.id !== id,
    );
    saveData(data);

    return { ok: true, value: reservation };
  },
};

function loadData(): StoredData {
  const rawData = localStorage.getItem(storageKey);
  if (!rawData) {
    const initialData = createInitialData();
    saveData(initialData);
    return initialData;
  }

  try {
    const parsedData = storedDataSchema.safeParse(JSON.parse(rawData));
    if (parsedData.success) {
      return parsedData.data;
    }
  } catch {
    localStorage.removeItem(storageKey);
  }

  const initialData = createInitialData();
  saveData(initialData);
  return initialData;
}

function saveData(data: StoredData) {
  localStorage.setItem(storageKey, JSON.stringify(data));
}

function createInitialData(): StoredData {
  const now = new Date().toISOString();
  const today = new Date();
  const rooms: Room[] = [
    {
      id: 1,
      name: "大会議室",
      capacity: 16,
      description: "モニター、ホワイトボードあり",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 2,
      name: "第1会議室",
      capacity: 8,
      description: "オンライン会議用マイクあり",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 3,
      name: "集中ブース",
      capacity: 2,
      description: null,
      createdAt: now,
      updatedAt: now,
    },
  ];
  const reservations: Reservation[] = [
    {
      id: 1,
      roomId: 1,
      roomName: "大会議室",
      title: "朝会",
      startAt: createLocalDateTime(today, 10, 0),
      endAt: createLocalDateTime(today, 10, 30),
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 2,
      roomId: 2,
      roomName: "第1会議室",
      title: "週次定例",
      startAt: createLocalDateTime(today, 13, 0),
      endAt: createLocalDateTime(today, 14, 0),
      createdAt: now,
      updatedAt: now,
    },
  ];

  return {
    rooms,
    reservations,
    nextRoomId: 4,
    nextReservationId: 3,
  };
}

function createLocalDateTime(date: Date, hours: number, minutes: number) {
  const nextDate = new Date(date);
  nextDate.setHours(hours, minutes, 0, 0);
  return nextDate.toISOString();
}

function normalizeOptionalText(value: string | undefined) {
  const trimmedValue = value?.trim() ?? "";
  return trimmedValue.length > 0 ? trimmedValue : null;
}

function hasOverlappingReservation(
  reservations: Reservation[],
  roomId: number,
  startAt: string,
  endAt: string,
) {
  const startTime = new Date(startAt).getTime();
  const endTime = new Date(endAt).getTime();
  return reservations.some((reservation) => {
    const reservationStartTime = new Date(reservation.startAt).getTime();
    const reservationEndTime = new Date(reservation.endAt).getTime();
    return (
      reservation.roomId === roomId &&
      reservationStartTime < endTime &&
      startTime < reservationEndTime
    );
  });
}

function compareRooms(first: Room, second: Room) {
  return first.id - second.id;
}

function compareReservations(first: Reservation, second: Reservation) {
  const startDifference = new Date(first.startAt).getTime() - new Date(second.startAt).getTime();
  return startDifference === 0 ? first.id - second.id : startDifference;
}

function formatReservationDateTime(value: string) {
  return new Intl.DateTimeFormat("ja-JP", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function formatShortTime(value: string) {
  return new Intl.DateTimeFormat("ja-JP", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function isSameLocalDate(first: Date, second: Date) {
  return (
    first.getFullYear() === second.getFullYear() &&
    first.getMonth() === second.getMonth() &&
    first.getDate() === second.getDate()
  );
}

const rootElement = document.getElementById("root");

if (rootElement === null) {
  throw new Error("Root element was not found.");
}

createRoot(rootElement).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
