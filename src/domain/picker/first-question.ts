export interface Question {
    title: string;
    options: [string, string, string?][];
}
export const firstQuestion: Question = {
    title: "平时怎么用 AI 写代码？",
    options: [
        ["对话提问", "贴代码，问它怎么改", "M4 4h16v13H9l-5 4zM8 9h8m-8 4h4"],
        ["边写边补全", "在编辑器里逐段写", "M7 7l-5 5 5 5m10-10 5 5-5 5M14 4l-4 16"],
        ["交给 AI 执行", "自动改文件、跑命令", "M10 4q0 8 8 8-8 0-8 8 0-8-8-8 8 0 8-8ZM19 2v6m-3-3h6m-3 11v5m-2.5-2.5h5"],
        ["还没用过", "想先试一试", "M12 21v-5Q3 16 3 7q9 0 9 9v-4q0-9 9-9 0 9-9 9"],
    ],
};
