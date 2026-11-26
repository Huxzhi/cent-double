/** 账本名同时用作本机数据库名和远端目录名。 */
export interface BookConfig {
  readonly name: string;
  readonly remote: {
    readonly provider: "github" | "webdav";
    readonly root: string;
  } | null;
}
