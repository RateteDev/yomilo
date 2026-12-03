mod code;
mod model;

pub use code::{
    CodeLanguage, CodeLanguageDefinition, PLAIN_LANGUAGE_NAMES, code_languages,
    recognize_code_language,
};
pub use model::*;

use crate::{
    BlockNode, CodeEntry, Directive, DirectiveContent, FoldIntent, HeadingLevel, Located, Segment,
    SegmentContent, SourceSpan,
};
use std::collections::BTreeSet;

/// 確定したセグメントを1つ描画準備する。前後のセグメントには依存しないため、どの順に準備してもよい。
pub fn prepare_segment(segment: &Segment) -> Result<RenderSegment, PreparationError> {
    let content = match &segment.content {
        SegmentContent::Frontmatter(frontmatter) => {
            RenderSegmentContent::Frontmatter(frontmatter.clone())
        }
        SegmentContent::Block(block) => RenderSegmentContent::Block(Located {
            value: Builder.block(&block.value, segment.span)?,
            span: block.span,
        }),
        SegmentContent::Rejected(rejected) => RenderSegmentContent::Rejected(rejected.clone()),
    };
    Ok(RenderSegment {
        index: segment.index,
        content,
    })
}

struct Builder;

impl Builder {
    fn blocks(
        &mut self,
        source: &[Located<BlockNode>],
    ) -> Result<Vec<Located<RenderBlockNode>>, PreparationError> {
        source
            .iter()
            .map(|block| {
                Ok(Located {
                    value: self.block(&block.value, block.span)?,
                    span: block.span,
                })
            })
            .collect()
    }

    fn block(
        &mut self,
        block: &BlockNode,
        span: SourceSpan,
    ) -> Result<RenderBlockNode, PreparationError> {
        Ok(match block {
            BlockNode::Heading(heading) => {
                let fold = match heading.fold {
                    FoldIntent::None => SectionFold::None,
                    FoldIntent::InitiallyOpen => SectionFold::Open,
                    FoldIntent::InitiallyClosed => SectionFold::Closed,
                };
                if heading.level == HeadingLevel::H1 {
                    RenderBlockNode::Title(RenderTitle {
                        fold,
                        content: heading.content.clone(),
                    })
                } else {
                    let id =
                        heading
                            .id
                            .clone()
                            .ok_or_else(|| PreparationError::InvalidDocument {
                                message: "A section heading must have a Core-assigned ID"
                                    .to_owned(),
                                span,
                            })?;
                    RenderBlockNode::SectionHeading(RenderSectionHeading {
                        id,
                        level: heading.level,
                        fold,
                        content: heading.content.clone(),
                    })
                }
            }
            BlockNode::Paragraph(paragraph) => RenderBlockNode::Paragraph(paragraph.clone()),
            BlockNode::List(list) => {
                let items = list
                    .items
                    .iter()
                    .map(|item| {
                        Ok(Located {
                            value: RenderListItem {
                                spread: item.value.spread,
                                blocks: self.blocks(&item.value.blocks)?,
                            },
                            span: item.span,
                        })
                    })
                    .collect::<Result<_, PreparationError>>()?;
                RenderBlockNode::List(RenderList {
                    kind: list.kind,
                    spread: list.spread,
                    items,
                })
            }
            BlockNode::Quote(quote) => RenderBlockNode::Quote(RenderQuote {
                blocks: self.blocks(&quote.blocks)?,
            }),
            BlockNode::CodeBlock(code) => RenderBlockNode::CodeBlock(code::prepare_code(code)?),
            BlockNode::Table(table) => RenderBlockNode::Table(table.clone()),
            BlockNode::ThematicBreak => RenderBlockNode::ThematicBreak,
            BlockNode::Directive(directive) => {
                RenderBlockNode::Directive(self.directive(directive, span)?)
            }
        })
    }

    fn directive(
        &mut self,
        directive: &Directive,
        span: SourceSpan,
    ) -> Result<RenderDirective, PreparationError> {
        let attributes = directive
            .attributes
            .iter()
            .map(|attribute| RenderDirectiveAttribute {
                name: attribute.name.clone(),
                value: attribute.value.clone(),
            })
            .collect();
        let content = match &directive.content {
            DirectiveContent::None => RenderDirectiveContent::None,
            DirectiveContent::Blocks(blocks) => {
                RenderDirectiveContent::Blocks(self.blocks(blocks)?)
            }
            DirectiveContent::Text(text) => RenderDirectiveContent::Text(text.clone()),
            DirectiveContent::CodeEntries(entries) => {
                RenderDirectiveContent::CodeEntries(self.code_entries(entries, span)?)
            }
        };
        Ok(RenderDirective {
            name: directive.name.clone(),
            id: directive.id.clone(),
            attributes,
            content,
            data: serde_json::Value::Null,
        })
    }

    fn code_entries(
        &self,
        group: &[Located<CodeEntry>],
        span: SourceSpan,
    ) -> Result<Vec<Located<RenderCodeEntry>>, PreparationError> {
        if group.is_empty() {
            return Err(PreparationError::InvalidDocument {
                message: "Code entries must contain at least one labelled code block".to_owned(),
                span,
            });
        }
        let mut labels = BTreeSet::new();
        group
            .iter()
            .enumerate()
            .map(|(index, entry)| {
                if entry.value.label.trim().is_empty() || !labels.insert(&entry.value.label) {
                    return Err(PreparationError::InvalidDocument {
                        message: "Code entry labels must be nonempty and unique".to_owned(),
                        span: entry.span,
                    });
                }
                Ok(Located {
                    value: RenderCodeEntry {
                        index,
                        label: entry.value.label.clone(),
                        code: code::prepare_code(&entry.value.code)?,
                    },
                    span: entry.span,
                })
            })
            .collect()
    }
}
