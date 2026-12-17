/* Hiện văn bản có định dạng ở chế độ chỉ xem (trang việc, báo cáo tiến độ, nguồn, tổ hợp, tin, Trả lời dài): vẽ thẳng từ danh sách khối,
   không tạo trình soạn (trang có nhiều văn bản vẫn nhẹ). Cùng kiểu với ô soạn (RichText.module.css): khoảng cách giữa các khối đều nhau, khối con thụt cùng một khoảng.
   Đường dẫn http(s):// thành liên kết mở thẻ mới; nơi gọi có thể tự vẽ chữ (renderText, vd xem trước thư thay mã bằng dữ liệu mẫu). */
import { useState, type CSSProperties, type ReactNode } from 'react';
import { numberedListIndexes, tableCellInline, type RichTextBlock, type RichTextDoc, type RichTextInline, type RichTextStyles } from '@ulaw/shared';
import { findTextLinks, TEXT_LINK_ATTRS } from '../../lib/textLinks';
import styles from './RichText.module.css';

/** Dấu đầu dòng theo số gạch đầu dòng cha bọc ngoài: • ◦ ▪ rồi lặp lại (như ô soạn; cha là đoạn thường thì không tính). */
const BULLETS = ['•', '◦', '▪'];

/**
 * Màu chữ, màu nền (biến --rt-* trong tokens.css).
 * @param textColor        màu chữ; "default" hoặc không có: không tô
 * @param backgroundColor  màu nền
 * @returns                style cho thẻ; không tô gì thì undefined
 */
function colorStyle(textColor?: string, backgroundColor?: string): CSSProperties | undefined {
  const style: CSSProperties = {};
  if (textColor && textColor !== 'default') style.color = `var(--rt-${textColor})`;
  if (backgroundColor && backgroundColor !== 'default') style.backgroundColor = `var(--rt-${backgroundColor}-bg)`;
  return style.color || style.backgroundColor ? style : undefined;
}

/** Cách vẽ chữ của một khúc chữ (chưa bọc định dạng). */
type RenderText = (text: string) => ReactNode;

/**
 * Một khúc chữ cắt ra các đoạn thường / đường dẫn (đường dẫn thành liên kết mở thẻ mới).
 * @param text  chữ
 * @returns     các thẻ
 */
function textWithLinks(text: string): ReactNode[] {
  const pieces: ReactNode[] = [];
  let position = 0;
  for (const link of findTextLinks(text)) {
    if (link.start > position) pieces.push(text.slice(position, link.start));
    pieces.push(
      <a key={link.start} href={link.url} {...TEXT_LINK_ATTRS}>
        {text.slice(link.start, link.end)}
      </a>,
    );
    position = link.end;
  }
  if (position < text.length) pieces.push(text.slice(position));
  return pieces;
}

/**
 * Bọc khúc chữ theo định dạng: đậm, nghiêng, gạch chân, gạch ngang, màu.
 * @param content  nội dung bên trong
 * @param styles   định dạng
 * @returns        thẻ đã bọc
 */
function styled(content: ReactNode, textStyles: RichTextStyles | undefined): ReactNode {
  if (!textStyles) return content;
  let wrapped = content;
  if (textStyles.bold) wrapped = <strong>{wrapped}</strong>;
  if (textStyles.italic) wrapped = <em>{wrapped}</em>;
  if (textStyles.underline) wrapped = <u>{wrapped}</u>;
  if (textStyles.strike) wrapped = <s>{wrapped}</s>;
  const color = colorStyle(textStyles.textColor, textStyles.backgroundColor);
  return color ? <span style={color}>{wrapped}</span> : wrapped;
}

/**
 * Các khúc chữ của một khối / ô bảng.
 * @param inline  các khúc chữ
 * @param renderText  cách vẽ chữ
 * @returns       các thẻ
 */
function InlineContent({ inline, renderText }: { inline: readonly RichTextInline[]; renderText: RenderText }) {
  return (
    <>
      {inline.map((part, index) => (
        <span key={index}>{styled(renderText(part.text), part.styles)}</span>
      ))}
    </>
  );
}

/**
 * Khối thu gọn ▸: bấm để mở / đóng khối con; mặc định đóng như ô soạn.
 * @param props.title     dòng chữ của khối
 * @param props.children  khối con
 * @returns               khối thu gọn
 */
function ToggleBlock({ title, children, style }: { title: ReactNode; children: ReactNode; style?: CSSProperties }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={styles.vBlock} style={style}>
      <div className={styles.vRow}>
        <button type="button" className={`${styles.vToggle} ${open ? styles.vToggleOpen : ''}`} aria-expanded={open} aria-label={open ? 'Thu gọn' : 'Mở rộng'} onClick={() => setOpen((wasOpen) => !wasOpen)}>
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M5.5 3.5l6 4.5-6 4.5z" fill="currentColor" />
          </svg>
        </button>
        <div className={styles.vText}>{title}</div>
      </div>
      {open && children}
    </div>
  );
}

/**
 * Một dãy khối anh em và khối con của chúng.
 * @param props.blocks  các khối
 * @param props.depth   số gạch đầu dòng cha bọc ngoài, để chọn dấu đầu dòng
 * @param props.renderText  cách vẽ chữ
 * @returns             các khối
 */
function Blocks({ blocks, depth, renderText }: { blocks: readonly RichTextBlock[]; depth: number; renderText: RenderText }) {
  const numbers = numberedListIndexes(blocks);
  return (
    <>
      {blocks.map((block, index) => {
        const inline = Array.isArray(block.content) ? block.content : [];
        const text = inline.length ? <InlineContent inline={inline} renderText={renderText} /> : <br />;
        const style = colorStyle(block.props?.textColor, block.props?.backgroundColor);
        const align = block.props?.textAlignment && block.props.textAlignment !== 'left' ? { textAlign: block.props.textAlignment } : undefined;
        const children = block.children?.length ? (
          <div className={styles.vChildren}>
            <Blocks blocks={block.children} depth={block.type === 'bulletListItem' ? depth + 1 : depth} renderText={renderText} />
          </div>
        ) : null;

        // Khối thu gọn: khối con chỉ hiện khi mở
        if (block.type === 'toggleListItem') {
          return (
            <ToggleBlock key={index} title={<span style={align}>{text}</span>} style={style}>
              {children}
            </ToggleBlock>
          );
        }

        // Nội dung riêng của khối
        let own: ReactNode;
        if (block.type === 'divider') {
          own = <hr className={styles.vDivider} />;
        } else if (block.type === 'table') {
          const table = block.content && !Array.isArray(block.content) ? block.content : null;
          own = table && (
            <div className={styles.vTableWrap}>
              <table className={styles.vTable}>
                <colgroup>
                  {table.columnWidths.map((width, column) => (
                    <col key={column} style={width ? { width } : undefined} />
                  ))}
                </colgroup>
                <tbody>
                  {table.rows.map((row, rowIndex) => (
                    <tr key={rowIndex}>
                      {row.cells.map((cell, column) => {
                        const cellProps = Array.isArray(cell) ? undefined : cell.props;
                        return (
                          <td key={column} style={{ ...colorStyle(cellProps?.textColor, cellProps?.backgroundColor), textAlign: cellProps?.textAlignment }}>
                            <InlineContent inline={tableCellInline(cell)} renderText={renderText} />
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        } else if (block.type === 'heading') {
          const level = block.props?.level ?? 1;
          const Heading = `h${level}` as 'h1' | 'h2' | 'h3' | 'h4';
          own = (
            <Heading className={styles.vText} style={align}>
              {text}
            </Heading>
          );
        } else if (block.type === 'bulletListItem' || block.type === 'numberedListItem') {
          own = (
            <div className={styles.vRow}>
              <span className={styles.vMarker} aria-hidden="true">
                {block.type === 'bulletListItem' ? BULLETS[depth % BULLETS.length] : `${numbers[index]}.`}
              </span>
              <div className={styles.vText} style={align}>
                {text}
              </div>
            </div>
          );
        } else {
          own = (
            <p className={styles.vText} style={align}>
              {text}
            </p>
          );
        }

        return (
          <div key={index} className={`${styles.vBlock} ${block.type === 'heading' ? styles[`vH${block.props?.level ?? 1}`] : ''}`} style={style}>
            {own}
            {children}
          </div>
        );
      })}
    </>
  );
}

/**
 * Văn bản có định dạng, chỉ xem.
 * @param value      nội dung (danh sách khối)
 * @param renderText  cách vẽ chữ của từng khúc chữ; mặc định: chữ, đường dẫn thành liên kết
 * @returns          nội dung đã định dạng; không có thì không hiện gì
 */
export function RichTextView({ value, renderText = textWithLinks }: { value: RichTextDoc | null; renderText?: RenderText }) {
  if (!value) return null;
  return (
    <div className={`${styles.content} ${styles.view}`}>
      <Blocks blocks={value} depth={0} renderText={renderText} />
    </div>
  );
}
